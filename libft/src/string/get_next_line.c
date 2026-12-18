/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   get_next_line.c                                    :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2021/03/19 22:50:16 by manuel            #+#    #+#             */
/*   Updated: 2022/05/07 16:50:53 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "libft.h"

static char	*ft_straddc(char *s, char c)
{
	char	*s_new;
	int		len;

	if (s)
		len = ft_strlen(s);
	else
		len = 0;
	s_new = malloc(len + 2);
	if (!s_new)
		return (NULL);
	if (s)
	{
		ft_memcpy(s_new, s, len);
		free(s);
	}
	s_new[len] = c;
	s_new[len + 1] = 0;
	return (s_new);
}

int	get_next_line(int fd, char **line)
{
	int		nb;
	char	c;

	if (fd < 0 || !line)
		return (-1);
	*line = ft_strdup("");
	if (!*line)
		return (-1);
	while (1)
	{
		nb = read(fd, &c, 1);
		if (nb <= 0 || c == '\n')
			break ;
		*line = ft_straddc(*line, c);
		if (!*line)
			return (-1);
	}
	return (nb);
}
