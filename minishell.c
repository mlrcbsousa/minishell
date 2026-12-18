/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   minishell.c                                        :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2021/11/19 17:09:14 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 15:57:27 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

t_status	g_status;

static void	app_init(t_app *self, char *env[])
{
	set_env(self, env);
	g_status.value = 0;
	g_status.stopped = FALSE;
	g_status.in_pipe = FALSE;
	g_status.pid = 0;
	self->astree = NULL;
	self->env_raw = NULL;
	self->input_fd = -1;
	signal(SIGPIPE, SIG_DFL);
	if (!isatty(STDIN_FILENO) || tcgetattr(STDIN_FILENO, &(self->term)))
		return ;
	self->term.c_lflag &= ~ECHOCTL;
	tcsetattr(STDIN_FILENO, TCSANOW, &(self->term));
}

static void	app_destroy(t_app *self)
{
	env_destroy(self);
	if (!isatty(STDIN_FILENO))
		return ;
	self->term.c_lflag |= ECHOCTL;
	tcsetattr(STDIN_FILENO, TCSANOW, &self->term);
}

/* Blank lines and comments leave $? untouched, like bash */
void	app_loop(t_app *self, char *line)
{
	t_stack		analysed;
	t_astree	*astree;
	int			status;

	analysed = (t_stack){NULL, 0};
	if (line && *line && isatty(STDIN_FILENO))
		add_history(line);
	if (line && *line)
		lexical_analysis(line, ft_strlen(line), &analysed, self);
	free(line);
	astree = NULL;
	status = parse(&analysed, &astree);
	token_destroy(analysed.token);
	if (status != -1 && analysed.size)
		g_status.value = status;
	if (status || !analysed.size)
	{
		astree_destroy(astree);
		return ;
	}
	self->astree = astree;
	execute_tree(astree, self);
	astree_destroy(astree);
	self->astree = NULL;
}

static void	app_interactive(t_app *self)
{
	char	*line;

	set_signals();
	while (1)
	{
		line = readline("~$ ");
		if (!line)
		{
			printf("\033[1A");
			printf("\033[3C");
			printf("exit\n");
			break ;
		}
		app_loop(self, line);
	}
}

/* Non-tty stdin is read as a script, so `cmd | minishell` works */
int	main(int argc, char *argv[], char *env[])
{
	t_app	self;

	app_init(&self, env);
	if (argc > 1)
		g_status.value = script_open(argv[1], &self);
	else if (!isatty(STDIN_FILENO))
		g_status.value = script_read(STDIN_FILENO, &self);
	else
		app_interactive(&self);
	app_destroy(&self);
	return (g_status.value);
}
