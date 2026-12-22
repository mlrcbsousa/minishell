#include "libft.h"

void	*ft_memset(void *str, int c, size_t n)
{
	void	*buf;

	buf = str;
	while (n--)
		*(unsigned char *)str++ = (unsigned char)c;
	return (buf);
}
