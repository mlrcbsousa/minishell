#ifndef LIBFT_FILE_H
# define LIBFT_FILE_H

# include <fcntl.h>

# include "libft.h"

t_bool	ft_isfile_ext(char *filename, char *extension);
t_bool	ft_isfile(char *filename);

#endif
