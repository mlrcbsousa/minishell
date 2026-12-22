int	ft_strnchr(const char *str, int c)
{
	int	index;

	index = 0;
	while (*str)
	{
		if (*str++ == (char)c)
			return (index);
		index++;
	}
	return (-1);
}
