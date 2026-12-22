-- Help text now says to tick "Not applicable" instead of typing N/A
-- (owner, Dec 15), on the questions that show the tick box.
update public.form_questions
set help_text = replace(help_text, 'put N/A.', 'tick Not applicable.')
where allow_na and help_text like '%put N/A.%';
