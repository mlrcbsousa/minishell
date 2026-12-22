#include "libft.h"

t_bool	ft_streq(char const *s1, char const *s2)
{
	return (!!s1 && !!s2 && ft_ternary(ft_strcmp(s1, s2), FALSE, TRUE));
}
