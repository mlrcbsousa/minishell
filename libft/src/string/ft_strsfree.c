#include "libft.h"

void	ft_strsfree(char **strs)
{
	char	**tmp;

	if (!strs)
		return ;
	tmp = strs;
	while (*strs)
		free(*strs++);
	free(tmp);
}
