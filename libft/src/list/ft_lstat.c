#include "libft.h"

t_list	*ft_lstat(t_list *list, unsigned int nbr)
{
	unsigned int	i;

	i = 0;
	while (i++ < nbr)
	{
		if (!list)
			break ;
		list = list->next;
	}
	return (list);
}
