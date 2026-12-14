import { installClock } from './ui/sea-clock.js';
import { exitTunnel } from './world/seabed-field.js';
import { ReefReview } from './ui/reef-review.js';
import { createView } from './core/view.js';
import { SeaMirror } from './world/mirror.js';
import { Lens } from './world/lens.js';
import { DiveParticles } from './world/dive-particles.js';
import { WorldAudio } from './core/world-audio.js';
import { loadFishingGear } from './fishing/gear.js';
import { Fishing } from './fishing/fishing.js';
import { FishingJournal } from './fishing/journal.js';
import { Boat, bonfimPort, loadBoat } from './navigation/boat.js';
import { Input } from './player/input.js';
import { FreeFlight } from './player/free-flight.js';
import { Dive } from './player/dive.js';
import { Player } from './player/player.js';
import { createHud } from './ui/hud.js';
import { loadBonfim } from './world/bonfim.js';
import { bakeCoastMap } from './world/coast-map.js';
import { Chapel } from './world/chapel.js';
import { WorldCollision } from './world/collision.js';
import { Ocean } from './world/ocean.js';
import { Underwater } from './world/underwater.js';
import { ProceduralSeabed } from './world/procedural-seabed.js';
import { FpsBenchmark } from './core/fps-benchmark.js';
import { SandReview } from './core/sand-review.js';
import { GranitePass } from './world/granite.js';
import { DiveHabitats } from './world/dive-habitats.js';
import { loadFishSchool } from './world/fish-school.js';
import { Rain } from './world/rain.js';
import { Weather } from './world/weather.js';

const canvas = document.getElementById('viewport');
const hud = createHud();
const fixedStep = 1 / 120;

async function start() {
  const { scene, camera, renderer, lighting } = createView(canvas);
  const [bonfim, gear, school, boatModel] = await Promise.all([
    loadBonfim(scene, renderer.capabilities.getMaxAnisotropy()), loadFishingGear(scene, camera), loadFishSchool(scene), loadBoat(scene),
  ]);
  const { markers, mixer } = bonfim;
  const collision = new WorldCollision([bonfim.collision]);
  const chapel=new Chapel(scene,bonfim.model,collision);
  const weather = new Weather(renderer, lighting);
  const coast = bakeCoastMap(renderer, scene, markers.datum.y);
  const ocean = new Ocean(scene, markers.datum.y, camera.far, weather, coast);
  const rain = new Rain(scene, markers.datum.y, ocean.uniforms);
  const underwater = new Underwater(scene, ocean);
  const seabed = new ProceduralSeabed(scene, underwater);
  collision.reefRelief = seabed.relief;
  const habitats = new DiveHabitats(scene, underwater, gear.fishModels, collision);
  // Parse assets and construct static colliders once before interaction.
  await Promise.all([seabed.prepare(), habitats.load(), habitats.loadReference()]);
  const granite = new GranitePass(scene,underwater,seabed.templates,collision);
  const audio = new WorldAudio();
  const dive = new Dive(document.getElementById('air'));
  const journal = new FishingJournal(gear.fishModels);
  const spawnYaw = Math.atan2(markers.spawn.x - markers.spawnView.x, markers.spawn.z - markers.spawnView.z);
  const player = new Player(camera, collision, markers.spawn, markers.datum.y, spawnYaw);
  const flight = new FreeFlight(camera, markers.spawnView, markers.datum.y);
  const benchmark = new FpsBenchmark(camera);
  const boat = new Boat(boatModel, [bonfimPort(markers)], collision, ocean);
  const mirror=new SeaMirror(ocean,bonfim.model,boat.model);
  const lens=new Lens(scene,ocean);
  const particles=new DiveParticles(scene,ocean,underwater.lamp);
  const fishing = new Fishing(markers, collision, gear, school, boat);
  journal.equip(fishing.session,dive,player);
  const clock=installClock(journal,weather);
  let mode = 'menu';
  let previousWeather = 0;
  let rodWasVisible = false;
  let firstPlay = true;
  let previousTime;
  let elapsed = 0;
  let anchorNotice = '';
  let anchorNoticeFor = 0;
  let offeredInteraction = null;
  let habitatNotice = '';
  let habitatUntil = 0;

  function pause() {
    if (mode === 'menu' || mode === 'journal') return;
    const wasFlying = mode === 'flight';
    mode = 'menu';
    offeredInteraction = null;
    input.setActive(false);
    audio.quiet();
    if (wasFlying) {
      gear.rod.visible = rodWasVisible;
      hud.flying(false);
    } else hud.playing(false);
  }

  const input = new Input(canvas, pause, () => {
    if (mode === 'flight') {
      flight.reset();
      return;
    }
    player.reset();
    dive.reset();
    fishing.reset();
    boat.reset();
    chapel.reset();
    hud.select(0);
    anchorNoticeFor = 0;
    offeredInteraction = null;
    elapsed = 0;
  });
  journal.panel.addEventListener('close', () => {
    input.capture();
    mode = 'play';
    elapsed = 0;
    input.setActive(true);
  });
  journal.panel.addEventListener('keydown', event => {
    if (event.code === 'KeyJ' && !event.repeat) journal.panel.close();
  });

  camera.position.set(25.875, 12.5, 30.25);
  camera.lookAt(0.1, 2.0, 4.3);
  // Schedule the initial ring across frames, then warm the underwater programs.
  const probe = { position: markers.fishing };
  do {
    await new Promise(resolve => requestAnimationFrame(resolve));
    seabed.update(probe, true);
  } while (seabed.pending.length);
  habitats.model.visible = habitats.reference.visible = true;
  await renderer.compileAsync(scene,camera);
  habitats.model.visible = habitats.reference.visible = seabed.group.visible = false;
  const review = new ReefReview(camera, underwater.reef.reefStrength, () => habitats.prepareComparison(), active => {
    mode = active ? 'review' : 'menu';
    if (active) previousWeather = weather.elapsed;
    weather.testing=active;
    weather.elapsed = active ? 0 : previousWeather;
    weather.update();
    renderer.shadowMap.needsUpdate = true;
  });
  const measure = document.getElementById('fps-test');
  const sandReview = new SandReview(camera, ocean, renderer, active => {
    if (active) previousWeather = weather.elapsed;
    mode = active ? 'sand' : 'menu';
    weather.testing = active;
    weather.elapsed = active ? 0 : previousWeather;
    weather.update();
    renderer.shadowMap.needsUpdate = true;
    document.getElementById('menu').hidden = active;
  });
  measure.disabled = false;
  measure.addEventListener('click', () => {
    mode = 'benchmark';
    document.getElementById('menu').hidden = true;
    previousWeather = weather.elapsed;
    weather.testing=true;
    weather.elapsed = 0;
    weather.update();
    renderer.shadowMap.needsUpdate = true;
    benchmark.start();
  });
  document.getElementById('fps-close').addEventListener('click', () => {
    mode = 'menu';
    weather.testing=false;
    weather.elapsed = previousWeather;
    weather.update();
    renderer.shadowMap.needsUpdate = true;
    benchmark.panel.hidden = true;
    document.getElementById('menu').hidden = false;
    measure.focus();
  });
  hud.ready(() => {
    audio.start();
    mode = 'play';
    elapsed = 0;
    if (firstPlay) {
      player.reset();
      firstPlay = false;
    }
    hud.playing(true);
    input.setActive(true);
    input.capture();
  }, () => {
    mode = 'flight';
    flight.reset();
    rodWasVisible = gear.rod.visible;
    gear.rod.visible = false;
    hud.flying(true);
    input.setActive(true);
    input.capture();
  });

  renderer.setAnimationLoop(now => {
    const dt = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, 0.067);
    previousTime = now;
    if (mode === 'journal') {
      if(clock.preview){
        // Animate the preview without advancing fishing, physiology or world time.
        ocean.uniforms.time.value+=dt;
        weather.advanceSky(dt,camera,true);
        ocean.follow(camera);
        rain.update();
        chapel.illuminate(weather.uniforms.daylight.value);
        mirror.update(renderer,camera,now);
        renderer.render(scene,camera);
      }
      return;
    }
    let photograph=false;
    if (mode === 'benchmark' && (document.hidden || !benchmark.update(now))) {
      if (document.hidden) benchmark.start();
      return;
    }
    if (mode === 'play' || mode === 'flight') weather.advance(dt,mode==='flight'?flight.camera:camera);
    if (mode === 'sand') sandReview.frame(now);
    else ocean.advance(dt);
    mixer.update(dt);
    school.update(dt, weather);

    if (mode === 'play') {
      chapel.update(dt,player);
      const rodActive = fishing.session.controlsRod;
      const look = input.look(dt, rodActive);
      if (!rodActive) player.look(look);
      const commands = input.commands();
      if (commands.journal) {
        mode = 'journal';
        input.setActive(false);
        audio.quiet();
        clock.sync();
        journal.show();
        return;
      }
      if (commands.leaveBoat && boat.leave(player, true)) fishing.session.cancel();
      if (commands.slot && !rodActive) {
        hud.select(commands.slot);
        fishing.select(commands.slot === 1);
      }
      anchorNoticeFor = Math.max(0, anchorNoticeFor - dt);
      const movement = input.movement();
      const depth = boat.aboard ? 0 : ocean.surface(player.eye.x,player.eye.z)-player.eye.y;
      dive.update(dt,depth,movement,player.pace,commands.lamp);
      photograph=commands.photo && dive.submerged;
      if(dive.rescue && player.swimming)exitTunnel(player.eye,player.yaw,ocean.seaLevel,movement);
      if(dive.rescue && fishing.session.controlsRod) fishing.session.cancel();
      const fishingLocked = fishing.session.controlsRod;
      if (!fishingLocked && commands.anchor && boat.toggleAnchor()) {
        anchorNotice = boat.anchored ? 'Âncora baixada' : 'Âncora recolhida';
        anchorNoticeFor = 1.4;
      }
      if (!fishingLocked && commands.jump) player.requestJump();
      elapsed += dt;
      while (elapsed >= fixedStep) {
        if (boat.anchored) boat.pilot(fixedStep, movement, boat.aboard ? player : null);
        if (fishingLocked) {
          player.velocity.set(0, 0, 0);
          player.pace = 0;
          player.sprinting = false;
        } else if (boat.aboard) {
          if (!boat.anchored) boat.pilot(fixedStep, movement, player);
        } else {
          if (!boat.anchored && Math.abs(boat.speed) > .02) {
            boat.pilot(fixedStep, { forward: 0, strafe: 0, brake: true });
          }
          player.move(fixedStep, movement, ocean.surface(player.eye.x, player.eye.z));
          boat.keepPlayerOutside(player);
        }
        elapsed -= fixedStep;
      }
      boat.pose(dt);
      if (boat.aboard) boat.syncRider(player);
      player.syncCamera(dt);
      camera.updateMatrixWorld();

      let interaction = fishingLocked && !boat.aboard ? null : boat.interaction(player, camera);
      if(!fishingLocked && !boat.aboard)interaction=chapel.interaction(camera) ?? interaction;
      if (commands.interact && interaction && interaction.label === offeredInteraction?.label
          && interaction.door === offeredInteraction.door && interaction.port === offeredInteraction.port) {
        if(interaction.door)interaction.door.open=!interaction.door.open;
        else boat.interact(player, interaction);
        if (!boat.aboard) fishing.session.cancel();
        interaction = null;
        anchorNoticeFor = 0;
      }
      offeredInteraction = interaction;

      const previousCatchCount = fishing.session.caught;
      fishing.update(dt, commands.fishing, player, ocean, rodActive ? look : undefined);
      if (fishing.session.caught > previousCatchCount) {
        journal.record(fishing.session.fish, fishing.session.cast.habitat.name);
      }
      audio.update(ocean.time, fishing.session, depth, player.pace, dive);
      const pitch = camera.rotation.x;
      const message = fishing.feedback(pitch) || (anchorNoticeFor > 0 ? anchorNotice : boat.feedback(pitch))
        || (ocean.time < habitatUntil ? habitatNotice : '');
      const pull = fishing.session.state === 'hooked' ? fishing.session.tension : null;
      const visibleInteraction = interaction?.overboard && message ? null : interaction;
      hud.update(fishing.session.controlsRod ? null : visibleInteraction, message, pull,
        fishing.session);
    } else {
      boat.pose(dt);
      if (mode === 'flight') {
        flight.update(dt, input.look(dt), input.movement());
        input.commands();
      }
    }

    const activeCamera = mode === 'sand' ? sandReview.camera : mode === 'review' ? review.frame() : mode === 'benchmark' ? benchmark.camera : mode === 'flight' ? flight.camera : camera;
    ocean.trackBoat(boat.position, boat.yaw, boat.speed, boat.model);
    ocean.trackSchool(school.center);
    if (mode === 'play') ocean.trackSwimmer(player);
    ocean.follow(activeCamera);

    if (mode === 'play' && !boat.aboard) underwater.walker.copy(player.feet);
    else underwater.walker.set(0,1000,0);
    underwater.lamp.value=mode==='play' && dive.submerged && dive.lamp ? dive.strength : 0;
    underwater.update(activeCamera);
    const offshore = seabed.update(activeCamera, ocean.uniforms.immersed.value > .34, ocean.time);
    granite.update(activeCamera,ocean.time,mode==='sand' && sandReview.hybrid);

    const tour=mode==='sand' && sandReview.view===4;
    const swimming=mode==='play' && player.swimming && !boat.aboard;
    particles.update(activeCamera,tour || swimming,tour ? sandReview.exhale : dive.exhale,canvas.height);
    const visited = habitats.update(activeCamera, ocean.time, ocean.uniforms.rain.value, ocean.uniforms.daylight.value) ?? offshore;
    if (mode === 'play' && visited && journal.discover(visited)) {
      habitatNotice = `${visited.name} · Registrado no caderno`;
      habitatUntil = ocean.time + 3;
    }
    rain.update();
    const strike=weather.strike;
    if(strike && !strike.heard && weather.stormTime>=strike.at+1.85){
      strike.heard=true;
      if(mode==='play')audio.thunder();
    }
    lens.update(tour || swimming,ocean.uniforms.immersed.value);
    chapel.illuminate(weather.uniforms.daylight.value);
    mirror.update(renderer,activeCamera,now);
    if (mode === 'sand') sandReview.beginRender();
    renderer.render(scene, activeCamera);
    if (mode === 'sand') sandReview.report();
    if(photograph)journal.photograph(canvas,Math.max(0,ocean.seaLevel-camera.position.y),visited?.name??'Águas da Bonfim');
  });
}

start().catch(error => {
  console.error(error);
  hud.error('Não foi possível carregar a ilha. Confirme que o navegador tem WebGL 2 ativo.');
});
