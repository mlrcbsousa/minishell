/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   execute.c                                          :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/02/26 19:19:41 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 14:32:34 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

static void	execute_redirect_command(t_astree *node, t_executor *executor)
{
	t_io	*io;

	if (!node)
		return ;
	io = (t_io *)malloc(sizeof(t_io));
	io->next = NULL;
	io->type = node->type;
	io->data = ft_strdup(node->data);
	if (node->type == NODE_REDIRECT_IN)
		redirect_add_back(&executor->redirect_in, io);
	else if (node->type == NODE_HEREDOC)
		redirect_add_back(&executor->redirect_in, io);
	else if (node->type == NODE_REDIRECT_OUT)
		redirect_add_back(&executor->redirect_out, io);
	else if (node->type == NODE_APPEND)
		redirect_add_back(&executor->redirect_out, io);
	execute_redirect_command(node->left, executor);
}

void	execute_command_line(t_astree *node, t_executor executor,
	t_app *self)
{
	if (!node)
		return ;
	if (node->type == NODE_REDIRECT_IN
		|| node->type == NODE_REDIRECT_OUT
		|| node->type == NODE_HEREDOC
		|| node->type == NODE_APPEND)
	{
		execute_redirect_command(node, &executor);
		execute_simple_command(node->right, executor, self);
	}
	else if (node->type == NODE_CMDPATH)
		execute_simple_command(node, executor, self);
}

void	execute_tree(t_astree *node, t_app *self)
{
	if (!node)
		return ;
	heredoc_collect(node, self);
	if (node->type == NODE_PIPE)
		execute_pipeline(node, self);
	else
		execute_command_line(node, (t_executor){FALSE, FALSE, 0, 0, 0, 0},
			self);
}
