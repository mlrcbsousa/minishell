#include "libft.h"

t_list	*ft_lstfind(t_list *list, void *data, int (*cmp)(void *, void *))
{
	while (list)
	{
		if (cmp(list->content, data))
			break ;
		list = list->next;
	}
	return (list);
}
