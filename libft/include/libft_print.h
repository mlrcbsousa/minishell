#ifndef LIBFT_PRINT_H
# define LIBFT_PRINT_H

# include "libft.h"

void	ft_putchar_fd(char c, int fd);
void	ft_putstr_fd(char const *s, int fd);
void	ft_putendl_fd(char const *s, int fd);
void	ft_putnbr_fd(int nb, int fd);
void	ft_putnbr_base(long long nb, char *radix);
void	ft_putchar(char c);
void	ft_putstr(char *str);
void	ft_putendl(char *str);

#endif
