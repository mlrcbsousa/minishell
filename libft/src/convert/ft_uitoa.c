#include "libft.h"

static void	ft_uistr(char *str, unsigned int n)
{
	if (n > 9)
		ft_uistr(str - 1, n / 10);
	*str = n % 10 + 48;
}

char	*ft_uitoa(unsigned int n)
{
	char		*str;
	size_t		len;

	len = ft_ullen(n);
	str = (char *)malloc(sizeof(*str) * (len + 1));
	if (!str)
		return (NULL);
	ft_uistr(str + len - 1, n);
	*(str + len) = '\0';
	return (str);
}
