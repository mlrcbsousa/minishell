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
