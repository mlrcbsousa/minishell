#include "libft.h"

t_bool	ft_isnumber_u(char *str)
{
	if (!*str)
		return (FALSE);
	while (*str)
		if (!ft_isdigit(*str++))
			return (FALSE);
	return (TRUE);
}
