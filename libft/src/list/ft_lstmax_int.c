#include "libft.h"

void	*ft_lstmax_int(t_list *list)
{
	void	*max;

	if (!list)
		return (NULL);
	max = list->content;
	while (list)
	{
		if (*(int *)list->content > *(int *)max)
			max = list->content;
		list = list->next;
	}
	return (max);
}
