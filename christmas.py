
import math
import random
import shutil
import sys
import time

# ============================================
#       CHRISTMAS TREE 2.0
#       Optimized 3D ASCII Renderer
# ============================================

random.seed(42)

GREEN = [22, 28, 34, 40, 46, 82]
GOLD = [220, 221, 226]
RED = [160, 196]
SNOW = [252, 255, 250]

FOLIAGE = "#%&XV*+."
ESC = "\033["

def rgb(code):
    return f"{ESC}38;5;{code}m"

def make_tree():
    foliage = []
    decorations = []

    # Layered, radial branches
    for tier in range(12):
        y = 3.35 - tier * 0.55
        radius = 0.25 + tier * 0.265
        branch_count = 10 + tier

        for branch in range(branch_count):
            angle = (
                branch * 2 * math.pi / branch_count
                + tier * 0.41
            )

            length = radius * random.uniform(0.88, 1.12)

            for step in range(34):
                t = step / 33
                r = 0.12 + length * t

                # Slightly drooping branches
                yy = y - 0.48 * t

                x = r * math.cos(angle)
                z = r * math.sin(angle)

                for needle in range(2):
                    spread = random.uniform(-0.10, 0.10)
                    nr = random.uniform(-0.09, 0.12)

                    xx = x + nr * math.cos(angle + spread)
                    zz = z + nr * math.sin(angle + spread)
                    ny = yy + random.uniform(-0.10, 0.10)

                    foliage.append((
                        xx, ny, zz,
                        random.choice(FOLIAGE),
                        random.choice(GREEN)
                    ))

    # Trunk
    for y in range(-3, 0):
        for _ in range(70):
            foliage.append((
                random.uniform(-0.18, 0.18),
                y + random.uniform(0, 0.9),
                random.uniform(-0.18, 0.18),
                94, 130
            ))

    # Spherical-looking ornaments placed on branches
    for _ in range(48):
        y = random.uniform(-2.7, 2.8)
        radius = (3.25 - y) * 0.47
        radius = max(0.25, radius) * random.uniform(0.76, 0.98)
        angle = random.uniform(0, 2 * math.pi)

        decorations.append((
            radius * math.cos(angle),
            y,
            radius * math.sin(angle),
            random.choice(GOLD + RED)
        ))

    return foliage, decorations


TREE, ORNAMENTS = make_tree()

# Snow particles
snow = [
    [
        random.uniform(-5, 5),
        random.uniform(-5, 5),
        random.uniform(-5, 5),
        random.choice([".", "*", "·"])
    ]
    for _ in range(140)
]


def render(angle, width, height):
    screen = [
        [None for _ in range(width)]
        for _ in range(height)
    ]

    depth = [
        [float("inf") for _ in range(width)]
        for _ in range(height)
    ]

    ca = math.cos(angle)
    sa = math.sin(angle)

    focal = min(width * 0.78, height * 1.70)

    def project(x, y, z, char, col):
        # Rotate around vertical axis
        rx = x * ca - z * sa
        rz = x * sa + z * ca

        distance = 10.5 - rz

        if distance < 1:
            return

        scale = focal / distance

        sx = int(width / 2 + rx * scale * 1.8)
        sy = int(height * 0.57 - y * scale * 0.82)

        if not (0 <= sx < width and 0 <= sy < height):
            return

        if distance < depth[sy][sx]:
            depth[sy][sx] = distance
            screen[sy][sx] = (char, col)

    # Render foliage
    for x, y, z, shade, dark_shade in TREE:
        rotated_depth = x * sa + z * ca

        # Stable lighting based on camera direction
        light = max(0, min(1, (rotated_depth + 3.5) / 7))

        col = shade if light > 0.35 else 22
        char = FOLIAGE[int(light * (len(FOLIAGE) - 1))]

        project(x, y, z, char, col)

    # Render ornaments
    for x, y, z, col in ORNAMENTS:
        project(x, y, z, "●", col)

    # Render snow
    for x, y, z, char in snow:
        project(x, y, z, char, random.choice(SNOW))

    # Star above tree
    project(0, 4.05, 0, "✦", 226)

    # Convert frame to terminal text
    output = []

    for row in screen:
        line = []
        current_color = None

        for cell in row:
            if cell is None:
                line.append(" ")
                current_color = None
            else:
                char, col = cell

                if col != current_color:
                    line.append(rgb(col))
                    current_color = col

                line.append(char)

        line.append("\033[0m")
        output.append("".join(line))

    return "\n".join(output)


def update_snow():
    for particle in snow:
        particle[1] -= 0.055
        particle[0] += random.uniform(-0.025, 0.025)

        if particle[1] < -5:
            particle[0] = random.uniform(-5, 5)
            particle[1] = 5
            particle[2] = random.uniform(-5, 5)


def main():
    angle = 0
    start = time.perf_counter()

    sys.stdout.write("\033[2J\033[?25l")
    sys.stdout.flush()

    try:
        while True:
            terminal = shutil.get_terminal_size((110, 42))

            width = max(70, min(terminal.columns, 140))
            height = max(24, min(terminal.lines - 3, 48))

            frame = render(angle, width, height)

            elapsed = time.perf_counter() - start
            spin = int((angle % (2 * math.pi)) / (2 * math.pi) * 100)

            sys.stdout.write("\033[H")
            sys.stdout.write(
                "\033[38;5;226m"
                "                 M E R R Y   C H R I S T M A S"
                "\033[0m\n"
            )
            sys.stdout.write(
                "\033[38;5;245m"
                f"             3D ASCII TREE  |  ROTATION {spin:02d}%"
                "\033[0m\n"
            )
            sys.stdout.write(frame)
            sys.stdout.write(
                "\n\033[38;5;245m"
                "                   [ CTRL + C TO EXIT ]"
                "\033[0m"
            )
            sys.stdout.flush()

            angle += 0.035
            update_snow()

            # Consistent animation timing
            target = 1 / 30
            spent = time.perf_counter() - start
            time.sleep(max(0, target - (spent % target)))

    except KeyboardInterrupt:
        pass

    finally:
        sys.stdout.write("\033[0m\033[?25h\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
