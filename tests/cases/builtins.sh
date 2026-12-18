cd /
pwd
cd /tmp
pwd
env | grep -c "^PATH="
export A=1 B=2
env | grep "^[AB]=" | sort
