/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   execute_1.c                                        :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/12 14:21:53 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 14:22:13 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

// print_command(&command);
void	execute_simple_command(t_astree *simple_command_node,
	t_executor executor, t_app *self)
{
	t_command	command;

	command = (t_command){0, NULL, FALSE, FALSE, 0, 0, 0, 0};
	command_init(simple_command_node, &command, executor);
	command_execute(&command, self);
	command_destroy(&command);
}

/* Builtins run in this process: redirect, run, flush, then restore fds */
int	builtin_execute(t_bin *program, t_command *command, t_app *self)
{
	int	saved_in;
	int	saved_out;
	int	status;

	saved_in = dup(STDIN_FILENO);
	saved_out = dup(STDOUT_FILENO);
	status = EXIT_FAILURE;
	if (!run_setup_io(command, self))
		status = program(command, self);
	fflush(stdout);
	dup2(saved_in, STDIN_FILENO);
	dup2(saved_out, STDOUT_FILENO);
	close(saved_in);
	close(saved_out);
	return (status);
}

/* Fork one pipeline stage; the child never returns */
static pid_t	pipeline_stage(t_astree *node, t_executor executor,
	int unused_fd, t_app *self)
{
	pid_t	pid;

	pid = fork();
	if (pid < 0)
		perror("fork");
	if (pid != 0)
		return (pid);
	g_status.in_pipe = TRUE;
	signal(SIGINT, SIG_DFL);
	signal(SIGQUIT, SIG_DFL);
	if (unused_fd >= 0)
		close(unused_fd);
	execute_command_line(node, executor, self);
	exit(g_status.value);
}

/* Reap every stage; the pipeline status is the last stage's status */
static void	pipeline_wait(pid_t last, int count)
{
	int		status;
	pid_t	pid;

	g_status.pid = last;
	while (count-- > 0)
	{
		pid = wait(&status);
		if (pid == last)
			g_status.value = run_status(status);
	}
	g_status.pid = 0;
}

/* All stages start before any is waited on, so large outputs never block */
void	execute_pipeline(t_astree *node, t_app *self)
{
	int		fd[2];
	int		read_fd;
	int		count;
	pid_t	last;

	read_fd = -1;
	count = 0;
	while (node && node->type == NODE_PIPE && pipe(fd) == 0)
	{
		count += pipeline_stage(node->left, (t_executor){read_fd >= 0, TRUE,
				read_fd, fd[1], NULL, NULL}, fd[0], self) > 0;
		close(fd[1]);
		if (read_fd >= 0)
			close(read_fd);
		read_fd = fd[0];
		node = node->right;
	}
	last = pipeline_stage(node, (t_executor){read_fd >= 0, FALSE, read_fd,
			0, NULL, NULL}, -1, self);
	count += last > 0;
	if (read_fd >= 0)
		close(read_fd);
	pipeline_wait(last, count);
}
