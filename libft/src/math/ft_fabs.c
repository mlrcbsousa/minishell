#include "libft.h"

double	ft_fabs(double n)
{
	if (n == 0)
		return (0);
	return ((double)ft_ternary(n < 0, -1, 1) * n);
}
