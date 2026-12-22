#include "libft.h"

int	ft_abs(int n)
{
	return (ft_ternary(n < 0, -n, n));
}
