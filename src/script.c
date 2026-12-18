/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   script.c                                           :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/12 01:57:19 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 13:31:11 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

int	script_read(int fd, t_app *self)
{
	int		status;
	char	*line;

	status = 1;
	self->input_fd = fd;
	while (status > 0)
	{
		line = NULL;
		status = get_next_line(fd, &line);
		if (status >= 0)
			app_loop(self, line);
	}
	if (status < 0)
		return (EXIT_FAILURE);
	return (g_status.value);
}

int	script_open(char *filename, t_app *self)
{
	int	fd;
	int	status;

	fd = open(filename, O_RDONLY);
	if (fd < 0)
	{
		print_errno(filename, NULL);
		return (EXIT_FAILURE);
	}
	status = script_read(fd, self);
	if (close(fd))
	{
		print_errno(filename, NULL);
		return (EXIT_FAILURE);
	}
	if (status < 0)
		return (EXIT_FAILURE);
	return (status);
}

/* Heredoc lines come from the same place as commands: the prompt or the
** script, so `minishell < script` and `minishell script` work too */
static char	*heredoc_read_line(t_app *self)
{
	char	*line;
	int		status;

	if (self->input_fd < 0)
		return (readline("> "));
	line = NULL;
	status = get_next_line(self->input_fd, &line);
	if (status < 0 || (status == 0 && line && !*line))
	{
		free(line);
		return (NULL);
	}
	return (line);
}

static char	*heredoc_read(char *delimiter, t_app *self)
{
	char	*body;
	char	*line;

	body = ft_strdup("");
	while (body)
	{
		line = heredoc_read_line(self);
		if (!line || ft_streq(line, delimiter))
			break ;
		body = heredoc_append_line(body, get_expanded(line, self));
		free(line);
	}
	free(line);
	return (body);
}

/* Reads every heredoc body before anything runs, in the order they appear,
** and stores it in the node in place of the delimiter */
void	heredoc_collect(t_astree *node, t_app *self)
{
	char	*body;

	if (!node)
		return ;
	if (node->type == NODE_HEREDOC)
	{
		body = heredoc_read(node->data, self);
		free(node->data);
		node->data = body;
	}
	heredoc_collect(node->left, self);
	heredoc_collect(node->right, self);
}
