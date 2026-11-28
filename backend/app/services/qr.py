import io

import qrcode
from qrcode.constants import ERROR_CORRECT_M


def qr_png_bytes(data: str) -> bytes:
    """Render `data` as a QR code PNG, in memory."""
    qr = qrcode.QRCode(error_correction=ERROR_CORRECT_M, box_size=6, border=4)
    qr.add_data(data)
    qr.make(fit=True)
    buf = io.BytesIO()
    qr.make_image(fill_color="black", back_color="white").save(buf, format="PNG")
    return buf.getvalue()