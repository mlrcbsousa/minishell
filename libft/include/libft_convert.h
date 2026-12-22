#ifndef LIBFT_CONVERT_H
# define LIBFT_CONVERT_H

# include "libft.h"

double	ft_atof(char *str);
int		ft_atoi(const char *str);
long	ft_atol(const char *str);
char	*ft_itoa(int n);
char	*ft_uitoa(unsigned int n);
char	*ft_ultoa_base(unsigned long n, char *radix);

#endif
