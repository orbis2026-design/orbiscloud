@echo off
cd /d C:\orbis-bot

REM Activate venv
call .\.venv\Scripts\activate.bat

REM Install deps only if missing (fast no-op after first time)
python -m pip install -q -r requirements.txt

REM Start bot
python bot.py
