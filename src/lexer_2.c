#include "unix_shell.h"

void	lexer_end_read_token(t_lexer *lexer)
{
	if (lexer->data_i > 0)
	{
		lexer->token->data[lexer->data_i] = 0;
		lexer->token->next = (t_token *)malloc(sizeof(t_token));
		lexer->token = lexer->token->next;
		token_init(lexer->token, lexer->size - lexer->line_i);
		lexer->data_i = 0;
	}
}

static t_bool	is_dropped(char *raw, char *word)
{
	return (word && !*word && !ft_strchr(raw, LEXICAL_QUOTE)
		&& !ft_strchr(raw, LEXICAL_DQUOTE));
}

/* Unquoted words that expand to nothing are removed, like in bash */
void	lexer_expand(t_token **token, t_app *self)
{
	char	*word;
	t_token	*dropped;
	t_bool	drop;

	while (*token)
	{
		if ((*token)->type == LEXICAL_DEFAULT)
		{
			word = get_word((*token)->data, self);
			drop = is_dropped((*token)->data, word);
			free((*token)->data);
			(*token)->data = word;
			if (drop)
			{
				dropped = *token;
				*token = dropped->next;
				free(dropped->data);
				free(dropped);
				continue ;
			}
		}
		token = &(*token)->next;
	}
}
