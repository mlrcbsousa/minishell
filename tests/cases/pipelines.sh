seq 1 100000 | cat | wc -l
ls / | cat | cat | grep -c bin
ls / | false
echo $?
false | true
echo $?
echo into-file > piped.txt | cat
cat piped.txt
