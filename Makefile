CFLAGS	= -Wall -Wextra -Werror `pkg-config readline --cflags`
LINKS		= -Llibft -lft `pkg-config readline --libs`
CC			= gcc
RM			= rm -f
INC			= -Iinclude -Ilibft/include
OBJ			= ${SRC:.c=.o}
SRC			= unix_shell.c \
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

NAME		= unix-shell

${NAME}:	${OBJ}
					${MAKE} -C libft
					${CC} ${CFLAGS} ${OBJ} ${LINKS} -o $@

%.o:%.c
					${CC} ${CFLAGS} ${INC} -c $< -o $@

all:			${NAME}

bonus:		all

run:			${NAME}  ## build and start the shell
					./${NAME}

test:			${NAME}  ## compare with bash: at the prompt (pty), piped stdin, script file
					MODE=pty ./tests/run.sh ./${NAME}
					MODE=stdin ./tests/run.sh ./${NAME}
					MODE=file ./tests/run.sh ./${NAME}
					./tests/noninteractive.sh ./${NAME}

check:		## list TODOs
					-cat unix_shell.c src/*/* | grep TODO

docker:		## build, test and open the shell with only Docker installed
					docker build -t unix-shell .
					docker run --rm -it unix-shell

web:			## browser version (web/dist)
					cd web && npm ci && npm run build

docs:			web  ## docs site in site/ (demo at /demo/)
					cd website && npm ci && npm run build
					rm -rf site && cp -r website/out site

docs-serve:	web  ## live-reload docs at http://localhost:3000
					cd website && npm ci && npm run dev

e2e:			docs  ## Playwright on the built site (SITE_URL=... for the live one)
					cd web && npx playwright test

libft-sync:	## vendor c-stdlib release V (make libft-sync V=2.1.0); never edit libft/ by hand
					sh libft/sync.sh ${V}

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

.PHONY : 	all clean fclean re bonus run test check docker web docs docs-serve e2e libft-sync help debug
