#include "libft.h"

t_bool	ft_isnumber(char *str)
{
	if (*str == '-')
		str++;
	return (ft_isnumber_u(str));
}
