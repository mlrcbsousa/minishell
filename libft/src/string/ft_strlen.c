#include "libft.h"

// Let segfault when str is NULL so we know not to call funciton on NULL
size_t	ft_strlen(const char *str)
{
	size_t	length;

	length = 0;
	while (*str++)
		length++;
	return (length);
}
