/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   helpers_2.c                                        :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: msousa <msousa@student.42.fr>              +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2022/03/12 16:15:45 by msousa            #+#    #+#             */
/*   Updated: 2022/03/12 16:16:00 by msousa           ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

#include "minishell.h"

void	free_memory(t_app *self, t_command *command)
{
	if (command)
		command_destroy(command);
	if (self)
	{
		if (self->astree)
			astree_destroy(self->astree);
		env_destroy(self);
	}
}

static char	*join_free(char *word, char *part)
{
	char	*joined;

	joined = NULL;
	if (word && part)
		joined = ft_strjoin(word, part);
	free(word);
	free(part);
	return (joined);
}

static t_bool	is_expandable(char c)
{
	return (ft_isalpha(c) || c == EXPAND_USCORE || c == EXPAND_QUESTION);
}

/* Expands $? or $NAME at *raw and moves *raw past it */
static char	*expand_var(char **raw, t_app *self)
{
	char	*key;
	char	*value;

	(*raw)++;
	if (**raw == EXPAND_QUESTION)
	{
		(*raw)++;
		return (ft_itoa(g_status.value));
	}
	key = find_env_key(*raw);
	*raw += ft_strlen(key);
	value = get_env(key, self->env);
	free(key);
	if (!value)
		return (ft_strdup(""));
	return (ft_strdup(value));
}

/* Turns a raw token into a word: expands variables outside single quotes
** and removes the quotes, so a"b"'c'd becomes abcd */
char	*get_word(char *raw, t_app *self)
{
	char	*word;
	char	quote;

	word = ft_strdup("");
	quote = 0;
	while (word && *raw)
	{
		if (!quote && (*raw == LEXICAL_QUOTE || *raw == LEXICAL_DQUOTE))
			quote = *raw++;
		else if (quote && *raw == quote)
		{
			quote = 0;
			raw++;
		}
		else if (*raw == EXPAND_DOLLAR && quote != LEXICAL_QUOTE
			&& is_expandable(raw[1]))
			word = join_free(word, expand_var(&raw, self));
		else
			word = join_free(word, ft_substr(raw++, 0, 1));
	}
	return (word);
}
