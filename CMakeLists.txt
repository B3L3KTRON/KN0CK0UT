cmake_minimum_required(VERSION 3.22)
# Universal Binary (Apple Silicon + Intel), macOS 11+
set(CMAKE_OSX_ARCHITECTURES "arm64;x86_64" CACHE STRING "")
set(CMAKE_OSX_DEPLOYMENT_TARGET "11.0" CACHE STRING "")
project(KN0CK0UT VERSION 0.1.0 LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

if(DEFINED JUCE_DIR)
    add_subdirectory(${JUCE_DIR} JUCE)
else()
    include(FetchContent)
    FetchContent_Declare(JUCE GIT_REPOSITORY https://github.com/juce-framework/JUCE.git GIT_TAG 8.0.9 GIT_SHALLOW TRUE)
    FetchContent_MakeAvailable(JUCE)
endif()

juce_add_plugin(KN0CK0UT
    PRODUCT_NAME "KN0CK0UT"
    COMPANY_NAME "B3L3KTRON"
    BUNDLE_ID "com.b3l3ktron.kn0ck0ut"
    PLUGIN_MANUFACTURER_CODE B3LK
    PLUGIN_CODE Kn0k
    FORMATS AU VST3 Standalone
    IS_SYNTH TRUE
    NEEDS_MIDI_INPUT TRUE
    NEEDS_MIDI_OUTPUT TRUE
    VST3_CATEGORIES Instrument Drum
    AU_MAIN_TYPE kAudioUnitType_MusicDevice
    ICON_BIG "${CMAKE_CURRENT_SOURCE_DIR}/assets/KN0CK0UT_Icon.png"
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "KN0CK0UT setzt deine Beatbox ins Raster."
    NEEDS_WEB_BROWSER TRUE)

juce_add_binary_data(KnockoutUI SOURCES ui/index.html ui/engine.js ui/net.js ui/app.js ui/host.js ui/archivo.woff2)
set_target_properties(KnockoutUI PROPERTIES POSITION_INDEPENDENT_CODE ON)

target_sources(KN0CK0UT PRIVATE Source/Processor.cpp Source/Editor.cpp)
target_include_directories(KN0CK0UT PRIVATE Source)
target_compile_definitions(KN0CK0UT PUBLIC JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0 JUCE_VST3_CAN_REPLACE_VST2=0 JUCE_DISPLAY_SPLASH_SCREEN=0)
target_link_libraries(KN0CK0UT
    PRIVATE KnockoutUI juce::juce_audio_utils juce::juce_dsp juce::juce_gui_extra
    PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

option(KO_TESTS "Tests bauen" OFF)
if(KO_TESTS)
    juce_add_console_app(KnockoutTest PRODUCT_NAME "KnockoutTest" NEEDS_WEB_BROWSER TRUE)
    target_sources(KnockoutTest PRIVATE tests/Test.cpp Source/Processor.cpp Source/Editor.cpp)
    target_include_directories(KnockoutTest PRIVATE Source)
    target_compile_definitions(KnockoutTest PRIVATE JUCE_WEB_BROWSER=1 JUCE_USE_CURL=0 JucePlugin_Name="KN0CK0UT" KO_DATA="${CMAKE_CURRENT_SOURCE_DIR}/tests")
    target_link_libraries(KnockoutTest PRIVATE KnockoutUI juce::juce_audio_utils juce::juce_dsp juce::juce_gui_extra juce::juce_recommended_config_flags)
endif()
