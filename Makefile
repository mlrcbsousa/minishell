# **************************************************************************** #
#                                                                              #
#                                                         :::      ::::::::    #
#    Makefile                                           :+:      :+:    :+:    #
#                                                     +:+ +:+         +:+      #
#    By: msousa <msousa@student.42.fr>              +#+  +:+       +#+         #
#                                                 +#+#+#+#+#+   +#+            #
#    Created: 2021/10/29 15:00:20 by msousa            #+#    #+#              #
#    Updated: 2022/03/12 16:56:37 by msousa           ###   ########.fr        #
#                                                                              #
# **************************************************************************** #

CFLAGS	= -Wall -Wextra -Werror `pkg-config readline --cflags`
# Newer GCC defaults (C23, -fno-common) break this code base: keep the C17
# dialect and the old common-symbol behaviour, and don't fail on two warnings
# in the lexer (tracked as source fixes).
CFLAGS	+= -std=gnu17 -fcommon -Wno-misleading-indentation -Wno-unused-but-set-variable
LINKS		= -Llibft -lft `pkg-config readline --libs`
CC			= gcc
RM			= rm -f
INC			= -Iinclude -Ilibft/include
OBJ			= ${SRC:.c=.o}
SRC			= minishell.c \
					src/token.c \
					src/lexer.c \
					src/lexer_1.c \
					src/lexer_2.c \
					src/astree.c \
					src/parser.c \
					src/parser_1.c \
					src/parser_2.c \
					src/parser_3.c \
					src/utils/binary_paths.c \
					src/utils/signals.c \
					src/utils/helpers.c \
					src/utils/helpers_1.c \
					src/utils/helpers_2.c \
					src/execute.c \
					src/execute_1.c \
					src/command.c \
					src/builtins.c \
					src/builtins_1.c \
					src/builtins_2.c \
					src/run.c \
					src/run_1.c \
					src/run_2.c \
					src/env.c \
					src/env_1.c \
					src/test.c \
					src/script.c \
					src/redirect.c

NAME		= minishell

${NAME}:	${OBJ}
					${MAKE} -C libft
					${CC} ${CFLAGS} ${OBJ} ${LINKS} -o $@

%.o:%.c
					${CC} ${CFLAGS} ${INC} -c $< -o $@

all:			${NAME}

bonus:		all

run:			${NAME}  ## build and start the shell
					./${NAME}

test:			${NAME}  ## compare minishell with bash on tests/cases/*.sh
					./tests/run.sh ./${NAME}

style:		## norminette
					-norminette src minishell.c include libft

check:		## list TODOs
					-cat minishell.c src/*/* | grep TODO

docker:		## build, test and open the shell with only Docker installed
					docker build -t minishell .
					docker run --rm -it minishell

web:			## browser version (web/dist)
					cd web && npm ci && npm run build

docs:			web  ## docs site in site/ (demo at /demo/)
					cd website && npm ci && npm run build
					rm -rf site && cp -r website/out site

docs-serve:	web  ## live-reload docs at http://localhost:3000
					cd website && npm ci && npm run dev

e2e:			docs  ## Playwright on the built site (SITE_URL=... for the live one)
					cd web && npx playwright test

help:			## list targets
					@grep -E '^[a-z0-9-]+:.*##' Makefile | sed 's/:.*##/\t/' | expand -t 14

clean:
					${MAKE} clean -C libft
					${RM} ${OBJ}

fclean:		clean
					${RM} ${NAME}
					${RM} -r site web/dist website/out website/.next

re: 			fclean all

debug:		INC += -DDEBUG_MODE
debug:		CFLAGS += -g -fsanitize=address
debug:		clean
debug:		all

.PHONY : 	all clean fclean re bonus run test style check docker web docs docs-serve e2e help
