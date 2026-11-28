import hashlib
import hmac
import uuid


def new_serial() -> str:
    return str(uuid.uuid4())


def sign_serial(serial: str, secret: str) -> str:
    """HMAC-SHA256 of the serial. This hex string is what goes into the QR code."""
    return hmac.new(secret.encode(), serial.encode(), hashlib.sha256).hexdigest()
