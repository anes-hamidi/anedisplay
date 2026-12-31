"""Minimal zero-dependency QR Code generator (Byte mode, ECC Level M, Versions 1-6).

Produces crisp SVG (for /admin pairing card) and Unicode half-block ASCII (for terminal).
Uses ISO/IEC 18004 standard Reed-Solomon GF(256) encoding (poly 0x11d) and best-mask scoring.
"""
from __future__ import annotations

# (version, total_data_cw, ec_cw_per_block, group1_blocks, group1_data_cw, group2_blocks, group2_data_cw, align_centers)
_VERSION_SPEC_M: list[tuple[int, int, int, int, int, int, int, tuple[int, ...]]] = [
    (1, 16, 10, 1, 16, 0, 0, ()),
    (2, 28, 16, 1, 28, 0, 0, (6, 18)),
    (3, 44, 26, 1, 44, 0, 0, (6, 22)),
    (4, 64, 18, 2, 32, 0, 0, (6, 26)),
    (5, 86, 24, 2, 43, 0, 0, (6, 30)),
    (6, 108, 16, 4, 27, 0, 0, (6, 34)),
]

# GF(256) tables with primitive polynomial 0x11d
_EXP = [0] * 512
_LOG = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D
for _i in range(255, 512):
    _EXP[_i] = _EXP[_i - 255]


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _rs_generator(degree: int) -> list[int]:
    poly = [1]
    for i in range(degree):
        next_poly = [0] * (len(poly) + 1)
        root = _EXP[i]
        for j, coef in enumerate(poly):
            next_poly[j] ^= coef
            next_poly[j + 1] ^= _gf_mul(coef, root)
        poly = next_poly
    return poly


def _rs_remainder(data: list[int], ec_len: int) -> list[int]:
    gen = _rs_generator(ec_len)
    buf = list(data) + [0] * ec_len
    for i in range(len(data)):
        coef = buf[i]
        if coef != 0:
            for j in range(1, len(gen)):
                buf[i + j] ^= _gf_mul(gen[j], coef)
    return buf[len(data):]


def _select_version(byte_len: int):
    for spec in _VERSION_SPEC_M:
        total_data_cw = spec[1]
        # Byte mode indicator (4 bits) + count (8 bits for V1-V9) + data bytes + terminator (up to 4 bits)
        needed_bits = 4 + 8 + byte_len * 8
        if needed_bits <= total_data_cw * 8:
            return spec
    raise ValueError(f"Payload too long for QR V1-V6 Level M ({byte_len} bytes; max 106)")


def _encode_codewords(payload: bytes, spec) -> list[int]:
    _, total_data_cw, ec_len, g1_blocks, g1_cw, g2_blocks, g2_cw, _ = spec
    bits: list[int] = []

    def push(val: int, width: int) -> None:
        for shift in range(width - 1, -1, -1):
            bits.append((val >> shift) & 1)

    # Byte mode = 0100
    push(0b0100, 4)
    push(len(payload), 8)
    for b in payload:
        push(b, 8)

    capacity = total_data_cw * 8
    term = min(4, capacity - len(bits))
    push(0, term)
    while len(bits) % 8 != 0:
        bits.append(0)

    data_cw = []
    for i in range(0, len(bits), 8):
        byte = 0
        for j in range(8):
            byte = (byte << 1) | bits[i + j]
        data_cw.append(byte)

    pad_bytes = (0xEC, 0x11)
    pidx = 0
    while len(data_cw) < total_data_cw:
        data_cw.append(pad_bytes[pidx & 1])
        pidx += 1

    # Split into blocks and compute RS error correction
    blocks: list[list[int]] = []
    ec_blocks: list[list[int]] = []
    offset = 0
    for count, size in ((g1_blocks, g1_cw), (g2_blocks, g2_cw)):
        for _ in range(count):
            blk = data_cw[offset:offset + size]
            offset += size
            blocks.append(blk)
            ec_blocks.append(_rs_remainder(blk, ec_len))

    # Interleave data codewords, then EC codewords
    interleaved: list[int] = []
    max_data = max(len(b) for b in blocks)
    for i in range(max_data):
        for blk in blocks:
            if i < len(blk):
                interleaved.append(blk[i])
    for i in range(ec_len):
        for ecb in ec_blocks:
            interleaved.append(ecb[i])
    return interleaved


def _place_finder(grid: list[list[bool]], reserved: list[list[bool]], r0: int, c0: int) -> None:
    size = len(grid)
    for dr in range(-1, 8):
        for dc in range(-1, 8):
            r, c = r0 + dr, c0 + dc
            if not (0 <= r < size and 0 <= c < size):
                continue
            reserved[r][c] = True
            if 0 <= dr <= 6 and 0 <= dc <= 6:
                on_border = dr in (0, 6) or dc in (0, 6)
                in_center = 2 <= dr <= 4 and 2 <= dc <= 4
                grid[r][c] = on_border or in_center
            else:
                grid[r][c] = False


def _place_alignment(grid: list[list[bool]], reserved: list[list[bool]], centers: tuple[int, ...]) -> None:
    if not centers:
        return
    last = centers[-1]
    first = centers[0]
    for r0 in centers:
        for c0 in centers:
            # Skip positions overlapping the 3 finder patterns
            if (r0 == first and c0 == first) or (r0 == first and c0 == last) or (r0 == last and c0 == first):
                continue
            for dr in range(-2, 3):
                for dc in range(-2, 3):
                    r, c = r0 + dr, c0 + dc
                    reserved[r][c] = True
                    grid[r][c] = max(abs(dr), abs(dc)) in (0, 2)


def _format_bits(mask: int) -> int:
    # ECC Level M = 00
    data = (0b00 << 3) | mask
    rem = data << 10
    gen = 0b10100110111
    for i in range(4, -1, -1):
        if rem & (1 << (i + 10)):
            rem ^= gen << i
    return ((data << 10) | rem) ^ 0b101010000010010


def _apply_format(grid: list[list[bool]], reserved: list[list[bool]], mask: int) -> None:
    size = len(grid)
    fmt = _format_bits(mask)

    def bit(idx: int) -> bool:
        return bool((fmt >> idx) & 1)

    # Top-left copy (MSB = bit 14 at (8,0) .. LSB = bit 0 at (0,8))
    for i in range(6):
        grid[8][i] = bit(14 - i)
        reserved[8][i] = True
    grid[8][7] = bit(8)
    reserved[8][7] = True
    grid[8][8] = bit(7)
    reserved[8][8] = True
    grid[7][8] = bit(6)
    reserved[7][8] = True
    for i in range(6):
        grid[5 - i][8] = bit(5 - i)
        reserved[5 - i][8] = True

    # Bottom-left & top-right copy
    for i in range(7):
        grid[size - 1 - i][8] = bit(14 - i)
        reserved[size - 1 - i][8] = True
    for i in range(8):
        grid[8][size - 8 + i] = bit(7 - i)
        reserved[8][size - 8 + i] = True


def _mask_fn(mask: int, r: int, c: int) -> bool:
    if mask == 0:
        return (r + c) % 2 == 0
    if mask == 1:
        return r % 2 == 0
    if mask == 2:
        return c % 3 == 0
    if mask == 3:
        return (r + c) % 3 == 0
    if mask == 4:
        return (r // 2 + c // 3) % 2 == 0
    if mask == 5:
        return ((r * c) % 2 + (r * c) % 3) == 0
    if mask == 6:
        return ((r * c) % 2 + (r * c) % 3) % 2 == 0
    return ((r + c) % 2 + (r * c) % 3) % 2 == 0


def _penalty(grid: list[list[bool]]) -> int:
    n = len(grid)
    score = 0
    # Rule 1: runs of 5+ same color
    for row in grid:
        run = 1
        for c in range(1, n):
            if row[c] == row[c - 1]:
                run += 1
            else:
                if run >= 5:
                    score += run - 2
                run = 1
        if run >= 5:
            score += run - 2
    for c in range(n):
        run = 1
        for r in range(1, n):
            if grid[r][c] == grid[r - 1][c]:
                run += 1
            else:
                if run >= 5:
                    score += run - 2
                run = 1
        if run >= 5:
            score += run - 2
    # Rule 2: 2x2 blocks
    for r in range(n - 1):
        for c in range(n - 1):
            v = grid[r][c]
            if v == grid[r][c + 1] == grid[r + 1][c] == grid[r + 1][c + 1]:
                score += 3
    # Rule 4: dark ratio balance
    dark = sum(1 for row in grid for v in row if v)
    pct = (dark * 100) // (n * n)
    score += (abs(pct - 50) // 5) * 10
    return score


def encode_qr_matrix(text: str) -> list[list[bool]]:
    """Return a boolean matrix (True = dark module) without quiet zone."""
    payload = text.encode("utf-8")
    spec = _select_version(len(payload))
    version = spec[0]
    centers = spec[7]
    size = 17 + 4 * version
    codewords = _encode_codewords(payload, spec)

    base = [[False] * size for _ in range(size)]
    reserved = [[False] * size for _ in range(size)]

    _place_finder(base, reserved, 0, 0)
    _place_finder(base, reserved, 0, size - 7)
    _place_finder(base, reserved, size - 7, 0)
    _place_alignment(base, reserved, centers)

    # Timing patterns
    for i in range(8, size - 8):
        val = (i % 2 == 0)
        base[6][i] = val
        reserved[6][i] = True
        base[i][6] = val
        reserved[i][6] = True

    # Dark module
    base[4 * version + 9][8] = True
    reserved[4 * version + 9][8] = True

    # Reserve format info cells
    for i in range(9):
        reserved[8][i] = True
        reserved[i][8] = True
    for i in range(8):
        reserved[8][size - 1 - i] = True
        if i < 7:
            reserved[size - 1 - i][8] = True

    # Place data bits in upward/downward zigzag
    bits = []
    for cw in codewords:
        for shift in range(7, -1, -1):
            bits.append(bool((cw >> shift) & 1))

    bit_idx = 0
    upward = True
    col = size - 1
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for dc in (0, -1):
                c = col + dc
                if not reserved[r][c] and bit_idx < len(bits):
                    base[r][c] = bits[bit_idx]
                    bit_idx += 1
        col -= 2
        upward = not upward

    best_grid = None
    best_score = 10**9
    for mask in range(8):
        candidate = [list(row) for row in base]
        for r in range(size):
            for c in range(size):
                if not reserved[r][c] and _mask_fn(mask, r, c):
                    candidate[r][c] = not candidate[r][c]
        _apply_format(candidate, [list(row) for row in reserved], mask)
        sc = _penalty(candidate)
        if sc < best_score:
            best_score = sc
            best_grid = candidate

    assert best_grid is not None
    return best_grid


def render_qr_svg(text: str, quiet: int = 3, module_px: int = 8) -> str:
    matrix = encode_qr_matrix(text)
    n = len(matrix)
    dim = (n + 2 * quiet) * module_px
    paths: list[str] = []
    for r, row in enumerate(matrix):
        c = 0
        while c < n:
            if row[c]:
                start = c
                while c < n and row[c]:
                    c += 1
                x = (start + quiet) * module_px
                y = (r + quiet) * module_px
                w = (c - start) * module_px
                paths.append(f"M{x},{y}h{w}v{module_px}h-{w}z")
            else:
                c += 1
    d_attr = "".join(paths)
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" '
        f'width="{dim}" height="{dim}" role="img" aria-label="QR Code — AneDisplay">'
        f'<rect width="{dim}" height="{dim}" fill="#ffffff" rx="12"/>'
        f'<path d="{d_attr}" fill="#10243e"/></svg>'
    )


def render_qr_ascii(text: str, quiet: int = 2) -> str:
    matrix = encode_qr_matrix(text)
    n = len(matrix)
    full = [[False] * (n + 2 * quiet) for _ in range(quiet)]
    for row in matrix:
        full.append([False] * quiet + list(row) + [False] * quiet)
    full.extend([[False] * (n + 2 * quiet) for _ in range(quiet)])

    lines: list[str] = []
    for r in range(0, len(full), 2):
        top = full[r]
        bot = full[r + 1] if r + 1 < len(full) else [False] * len(top)
        chars = []
        for t, b in zip(top, bot):
            if t and b:
                chars.append("█")
            elif t:
                chars.append("▀")
            elif b:
                chars.append("▄")
            else:
                chars.append(" ")
        lines.append("".join(chars))
    return "\n".join(lines)
