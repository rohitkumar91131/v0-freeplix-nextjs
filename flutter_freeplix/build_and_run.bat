@echo off
REM Freeplix Flutter - Build and Run Script (Windows)
REM This script handles the complete build process for Android, iOS, and Web

setlocal enabledelayedexpansion

REM Colors and formatting (using text only since Windows batch doesn't support ANSI)
set RED=[31m
set GREEN=[32m
set YELLOW=[33m
set BLUE=[34m
set NC=[0m

REM Check if Flutter is installed
echo.
echo ================================
echo Checking Flutter Installation
echo ================================
flutter --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Flutter is not installed or not in PATH.
    echo Please install Flutter from https://flutter.dev
    exit /b 1
)
echo Flutter is installed successfully.

REM Check API keys
echo.
echo ================================
echo Checking API Keys
echo ================================
findstr "YOUR_TMDB_API_KEY" lib\services\tmdb_service.dart >nul 2>&1
if errorlevel 0 (
    echo WARNING: TMDB API key not set in lib/services/tmdb_service.dart
    echo Please set your API key before building.
    exit /b 1
)
echo TMDB API key is configured.

findstr "YOUR_GOOGLE_AI_API_KEY" lib\services\ai_service.dart >nul 2>&1
if errorlevel 0 (
    echo WARNING: Google AI API key not set (optional for AI features)
)

REM Parse command
if "%1"=="" (
    call :show_help
    exit /b 0
)

if /i "%1"=="check" (
    echo API keys and Flutter setup verified successfully.
    exit /b 0
)

if /i "%1"=="clean" (
    echo.
    echo ================================
    echo Cleaning Build Artifacts
    echo ================================
    flutter clean
    echo Build artifacts cleaned successfully.
    exit /b 0
)

if /i "%1"=="get" (
    echo.
    echo ================================
    echo Getting Dependencies
    echo ================================
    flutter pub get
    echo Dependencies installed successfully.
    exit /b 0
)

if /i "%1"=="analyze" (
    echo.
    echo ================================
    echo Running Code Analysis
    echo ================================
    flutter analyze --no-fatal-infos
    echo Code analysis complete.
    exit /b 0
)

if /i "%1"=="format" (
    echo.
    echo ================================
    echo Formatting Code
    echo ================================
    flutter format lib/ --set-exit-if-changed
    echo Code formatted successfully.
    exit /b 0
)

if /i "%1"=="build-android" (
    echo.
    echo ================================
    echo Building Android Release
    echo ================================
    flutter pub get
    flutter build apk --release
    echo.
    echo Android Release APK built: build\app\outputs\flutter-apk\app-release.apk
    exit /b 0
)

if /i "%1"=="build-ios" (
    echo.
    echo ================================
    echo Building iOS Release
    echo ================================
    echo Note: iOS builds are only available on macOS.
    echo Please use macOS for iOS builds.
    exit /b 1
)

if /i "%1"=="build-web" (
    echo.
    echo ================================
    echo Building Web Release
    echo ================================
    flutter pub get
    flutter build web --release
    echo.
    echo Web build complete in: build\web\
    exit /b 0
)

if /i "%1"=="run" (
    echo.
    echo ================================
    echo Running on Device/Emulator
    echo ================================
    flutter run
    exit /b 0
)

if /i "%1"=="devices" (
    echo.
    echo ================================
    echo Connected Devices
    echo ================================
    flutter devices
    exit /b 0
)

if /i "%1"=="full" (
    echo.
    echo ================================
    echo Starting Full Build Process
    echo ================================
    
    echo.
    echo Step 1: Clean
    flutter clean
    
    echo.
    echo Step 2: Get Dependencies
    flutter pub get
    
    echo.
    echo Step 3: Analyze Code
    flutter analyze --no-fatal-infos
    
    echo.
    echo Step 4: Format Code
    flutter format lib/
    
    echo.
    echo Step 5: Build Android
    flutter build apk --release
    
    echo.
    echo ================================
    echo Full Build Process Complete!
    echo ================================
    exit /b 0
)

if /i "%1"=="help" (
    call :show_help
    exit /b 0
)

echo Unknown command: %1
call :show_help
exit /b 1

:show_help
echo.
echo ================================
echo Freeplix Flutter Build Script
echo ================================
echo.
echo Usage: build_and_run.bat [COMMAND]
echo.
echo Commands:
echo   check           - Check Flutter installation and API keys
echo   clean           - Clean build artifacts
echo   get             - Get dependencies
echo   analyze         - Run code analysis
echo   format          - Format code
echo   build-android   - Build Android APK (release)
echo   build-web       - Build web app (release)
echo   run             - Run on connected device/emulator
echo   devices         - Show connected devices
echo   full            - Full build process
echo   help            - Show this help message
echo.
echo Examples:
echo   build_and_run.bat check
echo   build_and_run.bat get
echo   build_and_run.bat build-android
echo   build_and_run.bat run
echo   build_and_run.bat full
echo.
echo Note:
echo   - Ensure API keys are set before building
echo   - For iOS, you need to use macOS
echo   - For Android, ensure Android SDK is installed
echo.
exit /b 0
