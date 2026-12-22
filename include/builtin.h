#ifndef BUILTIN_H
# define BUILTIN_H

# include "unix_shell.h"

typedef struct s_bin_def	t_bin_def;
typedef struct s_command	t_command;
typedef struct s_app		t_app;

typedef int (t_bin)(t_command *, t_app *);

t_bin	*get_builtin(char *cmd_path);

#endif
