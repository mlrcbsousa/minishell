/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   run.c                                              :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/01 20:41:51 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 13:28:06 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

int	run_status(int status)
{
	if (WIFEXITED(status))
		return (WEXITSTATUS(status));
	if (WIFSIGNALED(status))
		return (128 + WTERMSIG(status));
	return (EXIT_FAILURE);
}

static void	run_exit_error(char *name)
{
	if (errno == ENOENT)
	{
		if (ft_strchr(name, '/'))
			print_errno(name, NULL);
		else
			print_error(name, NULL, "command not found");
		exit(127);
	}
	print_errno(name, NULL);
	exit(126);
}

/* Never returns: sets up io and replaces the process image */
void	run_exec(t_command *command, t_app *self)
{
	char	*path;

	if (run_setup_io(command, self))
		exit(EXIT_FAILURE);
	path = *command->argv;
	if (!ft_strchr(path, '/'))
		path = find_binary_path(path, self->env);
	errno = ENOENT;
	if (path && *command->argv[0])
		execve(path, command->argv, get_env_raw(self));
	run_exit_error(command->argv[0]);
}

int	run(t_command *command, t_app *self)
{
	int	status;

	if (g_status.in_pipe)
		run_exec(command, self);
	g_status.pid = fork();
	if (g_status.pid == 0)
		run_exec(command, self);
	else if (g_status.pid < 0)
	{
		perror("fork");
		g_status.pid = 0;
		return (EXIT_FAILURE);
	}
	waitpid(g_status.pid, &status, 0);
	g_status.pid = 0;
	return (run_status(status));
}
