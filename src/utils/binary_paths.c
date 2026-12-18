/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   binary_paths.c                                     :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/02/22 21:39:23 by ngregori          #+#    #+#             */
/*   Updated: 2022/03/09 14:41:34 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

char	**get_binary_paths(t_env *env)
{
	char	**paths;
	char	**save;
	char	*path;

	paths = NULL;
	path = get_env("PATH", env);
	if (path && *path)
		paths = ft_split(path, ':');
	save = paths;
	while (paths && *paths)
	{
		path = ft_strjoin(*paths, "/");
		free(*paths);
		*paths++ = path;
	}
	return (save);
}

/* Returns a malloc'd PATH match for name, or NULL */
char	*find_binary_path(char *name, t_env *env)
{
	char	**paths;
	char	*path;
	int		i;

	paths = get_binary_paths(env);
	path = NULL;
	i = 0;
	while (paths && paths[i] && !path)
	{
		path = ft_strjoin(paths[i++], name);
		if (access(path, F_OK) == -1)
		{
			free(path);
			path = NULL;
		}
	}
	if (paths)
		ft_free_string_arrays(paths);
	return (path);
}
