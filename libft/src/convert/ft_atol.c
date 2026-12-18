/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   ft_atol.c                                          :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/01/07 14:18:23 by msousa            #+#    #+#             */
/*   Updated: 2022/01/07 14:36:11 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "libft.h"

/*
** Out of range: a positive number returns -1 and a negative one returns 0,
** like the 2021 version, but checked before the multiply (no signed overflow).
*/
long	ft_atol(const char *str)
{
	int				sign;
	unsigned long	number;
	unsigned long	limit;

	sign = 1;
	number = 0;
	while (ft_isspace(*str))
		str++;
	if (*str == '-')
		sign = -1;
	if (*str == '-' || *str == '+')
		str++;
	limit = (unsigned long)LONG_MAX + (sign < 0);
	while (ft_isdigit(*str))
	{
		if (number > (limit - (*str - '0')) / 10)
			return (ft_ternary(sign < 0, 0, -1));
		number = number * 10 + (*str++ - '0');
	}
	if (sign < 0)
		return ((long)(0 - number));
	return ((long)number);
}
