// `listo` dice el bloque que pide la tarjeta. Con JACK, y un PipeWire que lo tenga forzado, no es el que se le ha pedido:
// aquí, con una biblioteca de JACK de mentira que contesta 128 y luego pide 1024.
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const deVerdad = ['/usr/lib/x86_64-linux-gnu', '/usr/lib/aarch64-linux-gnu', '/usr/lib64'].some(d => existsSync(`${d}/pipewire-0.3/jack/libjack.so.0`));
const salta = process.platform !== 'linux' ? 'solo en Linux'
  : spawnSync('g++', ['--version']).status !== 0 ? 'no hay g++ en este ordenador'
    : deVerdad ? 'aquí hay un PipeWire de verdad, y el programa lo busca antes' : false;

const JACK = `
#include <atomic>
#include <chrono>
#include <cstdint>
#include <cstdlib>
#include <thread>
static int (*proceso)(uint32_t, void*); static void* suyo; static float zona[8192]; static std::atomic<uint32_t> va{0};
static const char* puertos[] = {"Tarjeta:playback_1", "Tarjeta:playback_2", nullptr};
extern "C" {
void* jack_client_open(const char*, int, int*, ...) { return zona; }
int jack_client_close(void*) { return 0; }
uint32_t jack_get_sample_rate(void*) { return 48000; }
uint32_t jack_get_buffer_size(void*) { return 128; }
uint32_t jack_last_frame_time(void*) { return va; }
void* jack_port_get_buffer(void*, uint32_t) { return zona; }
int jack_set_process_callback(void*, int (*f)(uint32_t, void*), void* a) { proceso = f; suyo = a; return 0; }
int jack_set_xrun_callback(void*, int (*)(void*), void*) { return 0; }
void jack_on_shutdown(void*, void (*)(void*), void*) {}
void* jack_port_register(void*, const char*, const char*, unsigned long, unsigned long) { return zona; }
const char* jack_port_name(void*) { return "SynthiGME:salida"; }
const char** jack_get_ports(void*, const char*, const char*, unsigned long) { return puertos; }
int jack_connect(void*, const char*, const char*) { return 0; }
int jack_port_connected(void*) { return 1; }
void jack_free(void*) {}
int jack_activate(void*) {
  if (std::getenv("JACK_PARADO")) return 0;
  std::thread([] { for (;;) { proceso(1024, suyo); va += 1024; std::this_thread::sleep_for(std::chrono::microseconds(21333)); } }).detach();
  return 0;
}
}`;

it('el bloque que dice es el que hay, no el pedido', { skip: salta }, () => {
  const d = mkdtempSync(join(tmpdir(), 'synthi-bloque-'));
  try {
    execFileSync('bash', ['nativo/compilar.sh', 'linux', d]);
    writeFileSync(join(d, 'jack.cpp'), JACK);
    execFileSync('g++', ['-std=c++17', '-shared', '-fPIC', '-pthread', join(d, 'jack.cpp'), '-o', join(d, 'libjack.so.0')]);
    const dice = (opciones, env = {}) => spawnSync(join(d, 'synthigme-sonido'), ['--bloque', '128', ...opciones],
      { input: 'cuentas\nfin\n', encoding: 'utf8', env: { ...process.env, LD_LIBRARY_PATH: d, ...env } }).stdout.trim().split('\n').map(l => JSON.parse(l));

    const [{ listo }, { cuentas }] = dice(['--salida', 'jack']);
    assert.deepEqual([listo.por, listo.bloque, cuentas.bloque], ['JACK', 1024, 1024]);

    const [{ aviso }, parado] = dice(['--salida', 'jack'], { JACK_PARADO: '1' });
    assert.match(aviso, /no ha pedido sonido/);
    assert.equal(parado.listo.bloque, 128);

    assert.equal(dice(['--salida', 'nada'])[0].listo.bloque, 128);
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
});
