echo a > f.txt
echo b >> f.txt
pwd > p.txt
cat f.txt p.txt | wc -l
cat < missing.txt
echo $?
echo < missing.txt
echo $?
echo still here
