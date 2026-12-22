#include "libft.h"

void	*ft_lstmin_int(t_list *list)
{
	void	*min;

	if (!list)
		return (NULL);
	min = list->content;
	while (list)
	{
		if (*(int *)list->content < *(int *)min)
			min = list->content;
		list = list->next;
	}
	return (min);
}
