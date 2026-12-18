/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   run_1.c                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/05 17:37:51 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 14:36:26 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

static int	redirect_fd(char *path, int flags, int target)
{
	int	fd;

	fd = open(path, flags, S_IRUSR | S_IWUSR | S_IRGRP | S_IROTH);
	if (fd == -1)
	{
		print_errno(path, NULL);
		return (-1);
	}
	dup2(fd, target);
	close(fd);
	return (0);
}

int	run_setup_redirect_in(t_io *io)
{
	return (redirect_fd(io->data, O_RDONLY, STDIN_FILENO));
}

/* io->data holds the body read by heredoc_collect */
int	run_setup_heredoc(t_io *io, t_app *self)
{
	int	pipe_fd[2];

	(void)self;
	if (pipe(pipe_fd) == -1)
		return (-1);
	if (io->data)
		ft_putstr_fd(io->data, pipe_fd[1]);
	close(pipe_fd[1]);
	dup2(pipe_fd[0], STDIN_FILENO);
	close(pipe_fd[0]);
	return (0);
}

int	run_setup_redirect_out(t_io *io)
{
	return (redirect_fd(io->data, O_WRONLY | O_CREAT | O_TRUNC,
			STDOUT_FILENO));
}

int	run_setup_append(t_io *io)
{
	return (redirect_fd(io->data, O_WRONLY | O_CREAT | O_APPEND,
			STDOUT_FILENO));
}
