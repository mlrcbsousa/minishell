/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   run_2.c                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/10 02:30:13 by msousa            #+#    #+#             */
/*   Updated: 2022/03/10 02:30:45 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

int	run_setup_io_in(t_io *io, t_app *self)
{
	int	status;

	status = 0;
	while (io && !status)
	{
		if (io->type == NODE_REDIRECT_IN)
			status = run_setup_redirect_in(io);
		if (io->type == NODE_HEREDOC)
			status = run_setup_heredoc(io, self);
		io = io->next;
	}
	return (status);
}

int	run_setup_io_out(t_io *io)
{
	int	status;

	status = 0;
	while (io && !status)
	{
		if (io->type == NODE_REDIRECT_OUT)
			status = run_setup_redirect_out(io);
		if (io->type == NODE_APPEND)
			status = run_setup_append(io);
		io = io->next;
	}
	return (status);
}

/* Pipes first, then redirections, so `cmd > file | next` writes to file */
int	run_setup_io(t_command *command, t_app *self)
{
	if (command->stdin_pipe)
		dup2(command->pipe_read, STDIN_FILENO);
	if (command->stdout_pipe)
		dup2(command->pipe_write, STDOUT_FILENO);
	if (command->redirect_in && run_setup_io_in(command->redirect_in, self))
		return (-1);
	if (command->redirect_out && run_setup_io_out(command->redirect_out))
		return (-1);
	return (0);
}

char	*heredoc_append_line(char *body, char *line)
{
	char	*joined;
	char	*result;

	result = NULL;
	joined = NULL;
	if (body && line)
		joined = ft_strjoin(body, line);
	if (joined)
		result = ft_strjoin(joined, "\n");
	free(joined);
	free(body);
	free(line);
	return (result);
}
