/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   builtins.c                                         :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/01 20:18:59 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 16:06:01 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

t_bin	*get_builtin(char *cmd_path)
{
	static t_bin_def	builtins[7] = {
	{"echo", builtin_echo},
	{"cd", builtin_cd},
	{"pwd", builtin_pwd},
	{"export", builtin_export},
	{"unset", builtin_unset},
	{"env", builtin_env},
	{"exit", builtin_exit},
	};
	int					i;

	i = 0;
	while (i < 7)
	{
		if (ft_streq(cmd_path, builtins[i].name))
			return (builtins[i].builtin);
		i++;
	}
	return (NULL);
}

static t_bool	is_n_flag(char *arg)
{
	if (!arg || *arg++ != '-' || *arg != 'n')
		return (FALSE);
	while (*arg == 'n')
		arg++;
	return (*arg == '\0');
}

int	builtin_echo(t_command *command, t_app *self)
{
	t_bool	with_n;
	int		i;

	(void)self;
	i = 1;
	while (is_n_flag(command->argv[i]))
		i++;
	with_n = (i > 1);
	while (command->argv[i])
	{
		ft_putstr_fd(command->argv[i], STDOUT_FILENO);
		if (command->argv[++i])
			ft_putstr_fd(" ", STDOUT_FILENO);
	}
	if (!with_n)
		ft_putstr_fd("\n", STDOUT_FILENO);
	return (EXIT_SUCCESS);
}

int	builtin_cd(t_command *command, t_app *self)
{
	char	*path;
	int		status;

	status = EXIT_SUCCESS;
	if (command->argc == 1)
	{
		path = get_env("HOME", self->env);
		if (!path)
		{
			print_error("cd", NULL, "HOME not set");
			status = EXIT_FAILURE;
		}
	}
	else
		path = command->argv[1];
	if (status == EXIT_SUCCESS && chdir(path) == -1)
	{
		print_errno("cd", path);
		status = EXIT_FAILURE;
	}
	return (status);
}

int	builtin_exit(t_command *command, t_app *self)
{
	int	status;

	status = EXIT_SUCCESS;
	ft_putendl_fd("exit", STDERR_FILENO);
	if (command->argv[1] && !ft_isnumber(command->argv[1]))
	{
		print_error("exit", command->argv[1], "numeric argument required");
		status = 255;
	}
	else if (command->argc > 2)
	{
		print_error("exit", NULL, "too many arguments");
		return (EXIT_FAILURE);
	}
	if (command->argc != 1)
		status = ft_atoi(command->argv[1]);
	free_memory(self, command);
	exit(status);
	return (status);
}
