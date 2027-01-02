// The Blood orb emits a short list of immediate-mode primitives. Satisfy its
// imports directly in WebAssembly and share the typed output with WebGL.
// No allocation, pixel readback, system APIs or independent animation here.
#define MAX_VERTICES 80000
#define MAX_BATCHES 512
#define MAX_DEPTH 16
#define CHECK(x) do { if (!(x)) __builtin_trap(); } while (0)

extern double sin(double), cos(double);
typedef struct { double a, b, c, d; } Matrix;
typedef struct { float x, y, r, g, b, a, size; } Vertex;
typedef struct {
    int modes[MAX_BATCHES], firsts[MAX_BATCHES], counts[MAX_BATCHES];
    Vertex vertices[MAX_VERTICES];
} Output;

static Output output;
static Matrix m, stack[MAX_DEPTH];
static Vertex ink;
static int count, batches, depth, open;

Output *beginFrame(double sx, double sy) {
    m = (Matrix){sx, 0, 0, sy};
    ink = (Vertex){.size = 1};
    depth = count = batches = open = 0;
    return &output;
}

void glPushMatrix(void) {
    CHECK(depth < MAX_DEPTH);
    stack[depth++] = m;
}
void glPopMatrix(void) {
    CHECK(depth > 0);
    m = stack[--depth];
}
void glTranslated(double x, double y, double z) {
    CHECK(x == 0 && y == 0 && z == 0);
}
void glScaled(double x, double y, double z) {
    m.a *= x;
    m.b *= x;
    m.c *= y;
    m.d *= y;
}
void glRotated(double degrees, double x, double y, double z) {
    CHECK(x == 0 && y == 0 && z == 1);
    double angle = (degrees * 3.141592653589793) / 180;
    double co = cos(angle), si = sin(angle);
    Matrix old = m;
    m.a = old.a * co + old.c * si;
    m.b = old.b * co + old.d * si;
    m.c = old.c * co - old.a * si;
    m.d = old.d * co - old.b * si;
}

void glBlendFunc(unsigned src, unsigned dst) {} // fixed additive pass
void glLineWidth(float n) {} // one device pixel on WebGL
void glPointSize(float n) { ink.size = n; }
void glBegin(unsigned mode) {
    CHECK(!open && batches < MAX_BATCHES);
    output.modes[batches] = mode;
    output.firsts[batches] = count;
    open = 1;
}
void glEnd(void) {
    CHECK(open);
    output.counts[batches] = count - output.firsts[batches];
    ++batches;
    open = 0;
}
void glColor4d(double r, double g, double b, double a) {
    ink.r = r;
    ink.g = g;
    ink.b = b;
    ink.a = a;
}
void glVertex2d(double x, double y) {
    CHECK(count < MAX_VERTICES && open);
    ink.x = m.a * x + m.c * y;
    ink.y = m.b * x + m.d * y;
    output.vertices[count++] = ink;
}
int endFrame(void) {
    CHECK(count && !depth && !open);
    return batches;
}
int maxVertices(void) { return MAX_VERTICES; }
int maxBatches(void) { return MAX_BATCHES; }
