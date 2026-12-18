/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   ft_putnbr_base.c                                   :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <mlrcbsousa@gmail.com>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2021/04/23 19:32:01 by msousa            #+#    #+#             */
/*   Updated: 2021/04/23 20:20:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "libft.h"

void	ft_putnbr_base(long long nb, char *radix)
{
	size_t	base;

	if (!radix)
		return ;
	base = ft_strlen(radix);
	if (nb < 0)
	{
		ft_putchar('-');
		nb *= -1;
	}
	if (nb > (long long)base - 1)
		ft_putnbr_base(nb / base, radix);
	ft_putchar(radix[nb % base]);
}
