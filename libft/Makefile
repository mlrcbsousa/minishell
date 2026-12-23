# c-stdlib (builds libft.a), vendored by sync.sh. Do not edit files here: change manuel-software/c-stdlib,
# release it, and run `sh libft/sync.sh <version>`; CI checks the copy matches libft.lock.
CFLAGS	?= -Wall -Wextra -Werror
CC		?= cc
NAME	= libft.a
SRCS	= $(sort $(wildcard src/*/*.c))
OBJS	= $(SRCS:src/%.c=obj/%.o)

$(NAME):	$(OBJS)
	ar rc $@ $^
	ranlib $@

obj/%.o:	src/%.c $(wildcard include/*.h)
	@mkdir -p $(dir $@)
	$(CC) $(CFLAGS) -Iinclude -c $< -o $@

all:	$(NAME)
bonus:	$(NAME)
clean:
	rm -rf obj
fclean:	clean
	rm -f $(NAME)
re:	fclean all

.PHONY: all bonus clean fclean re
