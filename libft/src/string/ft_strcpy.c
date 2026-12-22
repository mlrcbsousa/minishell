char	*ft_strcpy(char *dst, const char *src)
{
	char	*buf;

	buf = dst;
	while (*src)
		*buf++ = *src++;
	*buf = '\0';
	return (dst);
}
