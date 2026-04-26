#!/bin/bash

# Freeplix Flutter - Build and Run Script
# This script handles the complete build process for Android, iOS, and Web

set -e  # Exit on error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Functions
print_header() {
    echo -e "${BLUE}================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}================================${NC}"
}

print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠ $1${NC}"
}

# Check if Flutter is installed
check_flutter() {
    if ! command -v flutter &> /dev/null; then
        print_error "Flutter is not installed. Please install Flutter from https://flutter.dev"
        exit 1
    fi
    print_success "Flutter is installed"
}

# Check if required API keys are set
check_api_keys() {
    print_header "Checking API Keys"
    
    if grep -q "YOUR_TMDB_API_KEY" lib/services/tmdb_service.dart; then
        print_error "TMDB API key not set. Please set it in lib/services/tmdb_service.dart"
        exit 1
    fi
    print_success "TMDB API key is set"
    
    if grep -q "YOUR_GOOGLE_AI_API_KEY" lib/services/ai_service.dart; then
        print_warning "Google AI API key not set (optional). Set it in lib/services/ai_service.dart for AI features"
    else
        print_success "Google AI API key is set"
    fi
}

# Clean build artifacts
clean_build() {
    print_header "Cleaning Build Artifacts"
    flutter clean
    print_success "Build artifacts cleaned"
}

# Get dependencies
get_dependencies() {
    print_header "Getting Dependencies"
    flutter pub get
    print_success "Dependencies installed"
}

# Run code generation if needed
run_generation() {
    print_header "Running Code Generation"
    flutter pub run build_runner build --delete-conflicting-outputs 2>/dev/null || print_warning "No code generation needed"
    print_success "Code generation complete"
}

# Run linter
run_linter() {
    print_header "Running Linter"
    flutter analyze --no-fatal-infos 2>/dev/null || print_warning "Some lint warnings found"
    print_success "Linter check complete"
}

# Format code
format_code() {
    print_header "Formatting Code"
    flutter format lib/ --set-exit-if-changed 2>/dev/null || print_warning "Code formatting applied"
    print_success "Code formatted"
}

# Build for Android
build_android() {
    local build_type=$1
    local output_name=$2
    
    print_header "Building Android ${build_type^}"
    
    if [ "$build_type" = "debug" ]; then
        flutter build apk --debug -v
        print_success "Android Debug APK built: build/app/outputs/flutter-apk/app-debug.apk"
    elif [ "$build_type" = "release" ]; then
        flutter build apk --release -v
        print_success "Android Release APK built: build/app/outputs/flutter-apk/app-release.apk"
    fi
}

# Build for iOS
build_ios() {
    local build_type=$1
    
    print_header "Building iOS ${build_type^}"
    
    if [ "$build_type" = "debug" ]; then
        flutter build ios --debug -v
        print_success "iOS Debug build complete"
    elif [ "$build_type" = "release" ]; then
        flutter build ios --release -v
        print_success "iOS Release build complete"
    fi
}

# Build for Web
build_web() {
    local build_type=$1
    
    print_header "Building Web ${build_type^}"
    
    if [ "$build_type" = "release" ]; then
        flutter build web --release -v
        print_success "Web build complete: build/web/"
    fi
}

# Run on connected device/emulator
run_device() {
    print_header "Running on Device/Emulator"
    flutter run -v
}

# Show available devices
show_devices() {
    print_header "Available Devices"
    flutter devices
}

# Display usage information
show_usage() {
    cat << EOF
${BLUE}Freeplix Flutter Build Script${NC}

${GREEN}Usage:${NC}
  ./build_and_run.sh [COMMAND] [OPTIONS]

${GREEN}Commands:${NC}
  check          - Check Flutter installation and API keys
  clean          - Clean build artifacts
  get            - Get dependencies
  analyze        - Run linter and code analysis
  format         - Format code
  build-android  - Build Android APK (release)
  build-ios      - Build iOS app (release)
  build-web      - Build web app (release)
  run            - Run on connected device/emulator
  devices        - Show connected devices
  full           - Full build process (check→get→analyze→format→build)
  help           - Show this help message

${GREEN}Examples:${NC}
  ./build_and_run.sh check              # Check setup
  ./build_and_run.sh get                # Install dependencies
  ./build_and_run.sh build-android      # Build Android release
  ./build_and_run.sh run                # Run on device
  ./build_and_run.sh full               # Full build process

${YELLOW}Note:${NC}
  - Ensure API keys are set before building
  - For iOS, you need Xcode installed
  - For Android, you need Android SDK installed

EOF
}

# Main script logic
main() {
    case "${1:-help}" in
        check)
            check_flutter
            check_api_keys
            ;;
        clean)
            clean_build
            ;;
        get)
            get_dependencies
            ;;
        analyze)
            run_linter
            ;;
        format)
            format_code
            ;;
        build-android)
            check_flutter
            check_api_keys
            get_dependencies
            build_android "release"
            ;;
        build-ios)
            check_flutter
            check_api_keys
            get_dependencies
            build_ios "release"
            ;;
        build-web)
            check_flutter
            check_api_keys
            get_dependencies
            build_web "release"
            ;;
        run)
            check_flutter
            run_device
            ;;
        devices)
            show_devices
            ;;
        full)
            check_flutter
            check_api_keys
            clean_build
            get_dependencies
            run_linter
            format_code
            build_android "release"
            print_success "Full build process completed!"
            ;;
        help|*)
            show_usage
            ;;
    esac
}

# Run main function
main "$@"
