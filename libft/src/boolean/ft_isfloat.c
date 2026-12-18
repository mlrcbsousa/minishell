/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   ft_isfloat.c                                       :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2021/11/08 16:36:36 by msousa            #+#    #+#             */
/*   Updated: 2021/11/08 20:55:48 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "libft.h"

t_bool	ft_isfloat(char *str)
{
	if (!*str)
		return (FALSE);
	if (*str == '-')
		if (!ft_isdigit(*(++str)))
			return (FALSE);
	while (*str && *str != '.')
		if (!ft_isdigit(*str++))
			return (FALSE);
	if (*str == '.')
	{
		if (!ft_isdigit(*(++str)))
			return (FALSE);
		while (*str)
			if (!ft_isdigit(*str++))
				return (FALSE);
	}
	return (TRUE);
}
