// Passkeys from a phone used to run through FIDO's hybrid transport here: the QR and the Bluetooth listener needed
// macOS (Apple's browser entitlement and ble.swift). Union is Linux/Wayland only, so there is no passkey bridge:
// pages never register a WebAuthn request, and this module stays as the import point for the engine.
