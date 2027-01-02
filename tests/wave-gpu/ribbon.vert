#version 300 es
// Standalone compact ribbon experiment. Layout follows shared/orb/src/orb.blood.
precision highp float;
precision highp int;
uniform vec4 phase; // t, 1.76t, 1.43t and energy
uniform vec3 drift; // particle offset, sin(0.4t), cos(0.4t)
uniform highp sampler2D seeds;
out vec4 ink;
out vec2 xy; // test-only transform feedback, measured in clip coordinates

float wave(float u, float v) {
    float envelope = (1.-u*u)*(1.-0.34*u*u);
    float a = 11.5*u - phase.y + 0.53*sin(3.4*u+phase.x);
    float carrier = sin(a + v*1.04 + 0.38*sin(4.3*u+phase.x));
    float overtone = sin(19.*u+phase.z+v*1.74);
    return envelope*(12.+55.*phase.w)*(carrier+0.32*overtone+0.18*sin(5.*u+phase.x+v*4.));
}

void main() {
    // Every fourth line starts a group with two 322-vertex glow strips.
    // 4*361 + 2*322 = 2088. The last group has only three lines.
    int id = gl_VertexID;
    float u, v, offset = 0.;
    gl_PointSize = 1.;
    if (id >= 20519) {
        vec4 seed = texelFetch(seeds, ivec2(id-20519, 0), 0);
        u = fract(seed.x + drift.x)*2.-1.;
        v = seed.y;
        float h = dot(seed.zw, drift.zy);
        offset = 55.*h*h*h;
        ink = vec4(0.4, 0.78, 1., 0.62);
        gl_PointSize = 1.3;
    } else {
        int j = (id / 2088)*4;
        int i = id % 2088;
        if (i < 644) {
            u = float((i % 322) / 2)/80.-1.;
            v = float(j)/19.-1.;
            if (i % 2 == 0) ink = vec4(0.06, 0.38, 1., 0.18);
            else {
                offset = i < 322 ? 28. : -28.;
                ink = vec4(0.01, 0.12, 1., 0.);
            }
        } else {
            j += (i-644)/361;
            u = float((i-644) % 361)/180.-1.;
            v = float(j)/19.-1.;
            bool edge = j == 0 || j == 38 || j == 18;
            ink = edge ? vec4(0.82, 0.97, 1., 1.18)
                       : vec4(0.32, 0.72, 1., 0.37+0.13*cos(v*23.));
        }
    }
    ink.a *= (1.-u*u)*(1.-u*u);
    xy = vec2(375.*u*0.8, wave(u,v)+offset)*vec2(2./620., -2./620.*960./660.);
    gl_Position = vec4(xy, 0., 1.);
}
