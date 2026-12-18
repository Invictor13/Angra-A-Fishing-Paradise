import { atualizarVentoNatureza } from './world/natureza/carregador.js';
import { FreeFlight } from './player/free-flight.js';
import { Vector3 } from 'three';
import { installClock } from './ui/sea-clock.js';
import { IlhaVelha } from './world/ilha-velha.js';
import {riverChart} from './world/ilha-velha-aguas.js';
import foliageUrl from '../modelos/Ambientes/ilha-velha/folhagem.webp';
import cottonUrl from '../modelos/Ambientes/ilha-velha/fabric_pattern_07_col_1_1k.webp';
import facesUrl from '../modelos/Ambientes/ilha-velha/rostos.webp';
import {crossing,villagePort} from './navigation/crossing.js';
import { SandTracks } from './world/sand-tracks.js';
import { chunkSize, exitTunnel } from './world/seabed-field.js';
import { createView, warmVisible, warmDive, divePreview, shoreVisibility } from './core/view.js';
import { SeaMirror } from './world/mirror.js';
import { Lens } from './world/lens.js';
import { DiveParticles } from './world/dive-particles.js';
import { WorldAudio } from './core/world-audio.js';
import { loadFishingGear } from './fishing/gear.js';
import { Fishing } from './fishing/fishing.js';
import { FishingJournal } from './fishing/journal.js';
import { Boat, bonfimPort, loadBoat } from './navigation/boat.js';
import { Input } from './player/input.js';
import { Dive } from './player/dive.js';
import { Player } from './player/player.js';
import { loadPlayerBody } from './player/body.js';
import { createHud } from './ui/hud.js';
import { TouchControls } from './ui/touch-controls.js';
import { loadBonfim } from './world/bonfim.js';
import { limestoneColonies, ShoreWetness } from './world/bonfim-shore.js';
import { dressChapel, loadChapelPhotos } from './world/chapel-pbr.js';
import { populateBonfimNature } from './world/bonfim-pbr.js';
import { bakeCoastMap, trackIslandCoast } from './world/coast-map.js';
import { Chapel } from './world/chapel.js';
import { WorldCollision } from './world/collision.js';
import { Ocean } from './world/ocean.js';
import { Underwater } from './world/underwater.js';
import { ProceduralSeabed } from './world/procedural-seabed.js';
import { AutoTour, MenuShowcase } from './core/auto-tour.js';
import { GranitePass } from './world/granite.js';
import { ReefGarden } from './world/reef-garden.js';
import { loadReefMaps } from './world/reef-pbr.js';
import { DiveHabitats } from './world/dive-habitats.js';
import { loadFishSchool } from './world/fish-school.js';
import { Rain } from './world/rain.js';
import { Weather } from './world/weather.js';

const canvas = document.getElementById('viewport');
const hud = createHud();
const fixedStep = 1 / 120;
const yieldFrame = () => new Promise(resolve => setTimeout(resolve, 16));
const reportBoot = async (percent, stage) => {
  window.dispatchEvent(new CustomEvent('afp:progress', { detail: { percent, stage } }));
  await yieldFrame();
};

async function start() {
  await reportBoot(66, 'Desempacotando ilha do Bonfim e embarcação…');
  const { scene, camera, renderer, lighting, adjustResolution, finishFrame } = createView(canvas);
  const [bonfim, gear, school, boatModel, photos] = await Promise.all([
    loadBonfim(scene, renderer.capabilities.getMaxAnisotropy()), loadFishingGear(scene, camera), loadFishSchool(scene), loadBoat(scene),
    loadChapelPhotos(renderer.capabilities.getMaxAnisotropy()).catch(error=>{
      console.warn('Mantendo os materiais originais da Bonfim.',error);
      return null;
    }),
  ]);
  await reportBoot(74, 'Gerando recifes, cardumes e leito marinho…');
  const { markers, mixer } = bonfim;
  if(photos)dressChapel(bonfim.model,photos);
  const collision = new WorldCollision([bonfim.collision]);
  const chapel=new Chapel(scene,bonfim.model,collision);
  const weather = new Weather(renderer, lighting);
  const coast = bakeCoastMap(renderer, scene, markers.datum.y);
  const ocean = new Ocean(scene, markers.datum.y, camera.far, weather, coast, renderer.userData.limited, renderer.userData.light);
  const shoreline=new ShoreWetness();
  ocean.shoreline=shoreline;
  ocean.stoneMaps=photos?.rock;
  const rain = new Rain(scene, markers.datum.y, ocean.uniforms);
  const underwater = new Underwater(scene, ocean);
  const ilhaVelha = new IlhaVelha(scene, markers, collision);
  ilhaVelha.forest.url=foliageUrl;
  ilhaVelha.forest.cottonUrl=cottonUrl;
  ilhaVelha.photos=photos;
  gear.usePhotoFish(underwater);
  const seabed = new ProceduralSeabed(scene, underwater);
  collision.reefRelief = seabed.relief;
  const habitats = new DiveHabitats(scene, underwater, gear.fishModels, collision);
  // Parse assets and construct static colliders once before interaction.
  await Promise.all([seabed.prepare(), habitats.load(), loadReefMaps(underwater,renderer)
    .then(()=>habitats.loadReference())]);
  ilhaVelha.setSurfaceMaps(underwater.reefMaps,underwater);
  const updateCoast=trackIslandCoast(ocean,ilhaVelha.survey);
  await reportBoot(84, 'Modelando vegetação costeira e prainha…');
  const selectShoreDetails=populateBonfimNature(bonfim.model, ocean, underwater);
  const colonies=limestoneColonies(bonfim.model,ocean.seaLevel);
  if(colonies)underwater.shadeScene(colonies);
  await reportBoot(89, 'Preparando oceano e reflexos costeiros…');
  const granite = new GranitePass(scene,underwater,seabed.templates,collision);
  const coastView=shoreVisibility(bonfim.model);
  const garden = new ReefGarden(habitats.reference,underwater,renderer.userData.limited);
  const audio = new WorldAudio();
  const dive = new Dive(document.getElementById('air'));
  const journal = new FishingJournal(gear.fishModels, () => underwater.reefMaps);
  journal.river=riverChart(ilhaVelha.forest);
  const spawnYaw = Math.atan2(markers.spawn.x - markers.spawnView.x, markers.spawn.z - markers.spawnView.z);
  const player = new Player(camera, collision, markers.spawn, markers.datum.y, spawnYaw);
  const showcase = new MenuShowcase(camera, ocean, weather, renderer.userData.limited);
  const boat = new Boat(boatModel, [bonfimPort(markers),villagePort(markers)], collision, ocean);
  const mirror=new SeaMirror(ocean,bonfim.model,boat.model);
  const lens=new Lens(scene,ocean);
  const particles=new DiveParticles(scene,ocean,underwater.lamp);
  const fishing = new Fishing(markers, collision, gear, school, boat);
  const playerBody = await loadPlayerBody(scene, camera, gear, boat);
  ilhaVelha.forest.residentSource=playerBody;
  playerBody.facesUrl=facesUrl;
  const trip=crossing(boat,player,playerBody,camera,weather);
  let destination=null;
  const locationName=document.querySelector('#hud-journal-btn span');
  journal.travel=index=>{
    if(mode!=='journal'||!journal.chartPanel.open)return;
    destination=index;
    journal.chartPanel.close();
  };
  const tracks = new SandTracks(scene);
  underwater.shadeScene(playerBody.root);
  underwater.shadeScene(playerBody.compass);
  underwater.shadeScene(playerBody.handCamera);
  journal.equip(fishing.session,dive,player,boat);
  const clock=installClock(journal,weather);
  let mode = 'menu';
  let pausedFromFlight = false;
  let flightHudHidden = false;
  const flightControlsEl = document.getElementById('flight-controls');
  let firstPlay = true;
  let savedAtmosphere = null;
  let previousTime;
  let elapsed = 0;
  let anchorNotice = '';
  let anchorNoticeFor = 0;
  let offeredInteraction = null;
  let habitatNotice = '';
  let reply='',replyUntil=0;
  let habitatUntil = 0;
  let photoHintUntil = 0;
  let modalReturnMode = 'play';

  function openModal(openFn) {
    if (mode !== 'play' && mode !== 'flight') return;
    modalReturnMode = mode;
    mode = 'journal';
    input.setActive(false);
    touchControls?.sync({ mode });
    document.body.classList.add('modal-open');
    audio.quiet();
    clock.sync();
    openFn();
  }

  hud.onActions({
    onMap: () => openModal(() => journal.showChart(camera)),
    onBackpack: () => openModal(() => journal.showBackpack(camera)),
    onJournal: () => openModal(() => journal.show(camera)),
    onPause: () => pause(),
    onSlot: slot => {
      if (mode !== 'play' || fishing.session.controlsRod) return;
      hud.select(slot);
      fishing.select(slot === 1);
      if (slot === 4) openModal(() => clock.open());
    },
  });

  function savePlayAtmosphere() {
    savedAtmosphere = {
      climate: weather.climate,
      sea: weather.sea,
      hour: weather.hour,
      fixed: weather.fixed !== null,
      elapsed: weather.elapsed,
    };
  }

  function restorePlayAtmosphere() {
    if (!savedAtmosphere) return;
    weather.climate = savedAtmosphere.climate;
    weather.sea = savedAtmosphere.sea;
    weather.elapsed = savedAtmosphere.elapsed;
    weather.setHour(savedAtmosphere.hour, savedAtmosphere.fixed);
    ocean.uniforms.opticalDensity.value = 1;
    renderer.shadowMap.needsUpdate = true;
  }

  function pause() {
    if(mode==='crossing')return;
    if (mode === 'flight') {
      mode = 'menu';
      pausedFromFlight = true;
      document.body.classList.remove('modal-open');
      input.setActive(false);
      touchControls?.sync({ mode });
      hud.flying(false);
      if (flightOpen) flightOpen.textContent = 'Continuar voo';
      return;
    }
    if (mode === 'menu' || mode === 'journal' || mode === 'tour') return;
    mode = 'menu';
    offeredInteraction = null;
    document.body.classList.remove('modal-open');
    input.setActive(false);
    touchControls?.sync({ mode });
    audio.quiet();
    hud.playing(false);
  }

  let touchControls;
  const applyTouchMode = on => {
    hud.setTouch(on);
    fishing.touch = on;
    touchControls?.setEnabled(on);
  };

  const input = new Input(canvas, pause, () => {
    player.reset();
    dive.reset();
    fishing.reset();
    boat.reset();
    chapel.reset();
    replyUntil=0;
    hud.select(0);
    anchorNoticeFor = 0;
    offeredInteraction = null;
    elapsed = 0;
  }, applyTouchMode);
  touchControls = new TouchControls(input);
  applyTouchMode(input.touchUi);
  for (const [panel, closeKey] of [
    [journal.panel, 'KeyJ'],
    [journal.backpackPanel, 'KeyB'],
    [journal.chartPanel, 'KeyM'],
    [clock.modal, 'Digit4'],
  ]) {
    panel.addEventListener('close', () => {
      document.body.classList.remove('modal-open');
      if(panel===journal.chartPanel && destination!==null){
        mode='crossing';
        offeredInteraction=null;
        fishing.session.cancel();
        fishing.select(false);
        gear.hide();
        hud.select(0);
        journal.chart.target=null;
        dive.reset();
        elapsed=replyUntil=habitatUntil=anchorNoticeFor=0;
        document.getElementById('hud').hidden=true;
        trip.begin(destination);
        return;
      }
      input.capture();
      mode = modalReturnMode;
      if (mode === 'flight') {
        hud.flying(true);
        if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
      }
      elapsed = 0;
      input.setActive(true);
    });
    panel.addEventListener('keydown', event => {
      if (event.code === closeKey && !event.repeat) {
        event.preventDefault();
        panel.close();
      }
    });
  }

  camera.position.set(25.875, 12.5, 30.25);
  camera.lookAt(0.1, 2.0, 4.3);
  // The seabed streams the nearest chunk first as the camera approaches
  // the water. Avoid constructing nine dive chunks for the opening menu.
  await reportBoot(94, 'Compilando shaders, nuvens e iluminação…');
  await warmVisible(renderer,scene,camera,false,async fraction=>{
    await reportBoot(94+fraction*5, 'Compilando shaders, nuvens e iluminação…');
  });
  playerBody.root.visible = false;
  habitats.model.visible = habitats.reference.visible = seabed.group.visible = false;
  savePlayAtmosphere();
  const tourOpen = document.getElementById('tour-open');
  const flightOpen = document.getElementById('flight-open');
  const freeFlight = new FreeFlight(camera, new Vector3(0, 4, 0), ocean.seaLevel);
  const autoTour = new AutoTour(camera, ocean, weather, renderer, active => {
    if (active && !firstPlay) savePlayAtmosphere();
    mode = active ? 'tour' : 'menu';
    document.getElementById('menu').hidden = active;
    if (!active) {
      if (firstPlay) showcase.index = -1;
      else restorePlayAtmosphere();
      tourOpen?.focus();
    }
  });
  tourOpen?.addEventListener('click', () => autoTour.open());
  flightOpen?.addEventListener('click', () => {
    if (mode !== 'menu') return;
    if (firstPlay) restorePlayAtmosphere();
    if (!pausedFromFlight) {
      freeFlight.reset();
      flightHudHidden = false;
    }
    pausedFromFlight = false;
    mode = 'flight';
    showcase.active = false;
    playerBody.root.visible = false;
    hud.flying(true);
    if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
    input.setActive(true);
    input.capture();
  });
  window.addEventListener('keydown', event => {
    if (event.code === 'KeyH' && !event.repeat && mode === 'flight') {
      flightHudHidden = !flightHudHidden;
      if (flightControlsEl) flightControlsEl.hidden = flightHudHidden;
    }
  });
  window.dispatchEvent(new Event('afp:ready'));
  hud.ready(() => {
    audio.start();
    mode = 'play';
    pausedFromFlight = false;
    if (flightOpen) flightOpen.textContent = 'Voo Livre';
    elapsed = 0;
    showcase.active = false;
    if (firstPlay) {
      restorePlayAtmosphere();
      player.reset();
      firstPlay = false;
    }
    hud.playing(true);
    input.setActive(true);
    input.capture();
  });

  let nextFrame=0,lastMode,shadowFrame=0;
  let diveReady=false,preparingDive=false,prepareMode;
  let backgroundWarmup;
  const preview=divePreview(renderer,scene);
  const preparation=document.createElement('div');
  preparation.id='dive-preparation';
  preparation.setAttribute('role','status');
  preparation.textContent='Preparando o primeiro mergulho…';
  preparation.hidden=true;
  document.body.appendChild(preparation);
  document.addEventListener('visibilitychange',()=>{
    previousTime=undefined;
    nextFrame=0;
  });
  renderer.setAnimationLoop(now => {
    if(document.hidden)return;
    if(preparingDive && mode===prepareMode){
      previousTime=now;
      return;
    }
    if(preparingDive)preparation.hidden=true;
    const interval=1000/(mode==='menu'?(firstPlay?30:12):60);
    if(mode===lastMode && now+.5<nextFrame)return;
    nextFrame=mode!==lastMode || now-nextFrame>interval ? now+interval : nextFrame+interval;
    lastMode=mode;
    const dt = previousTime === undefined ? 0 : Math.min((now - previousTime) / 1000, 0.067);
    previousTime = now;
    if (mode === 'journal') {
      const mapOpen = journal.chartPanel.open;
      if(clock.preview || mapOpen){
        adjustResolution(dt);
        // Animate the preview without advancing fishing, physiology or world time.
        ocean.uniforms.time.value+=dt; ocean.updateTide(dt);
        weather.advanceSky(dt,camera,true);
        ocean.follow(camera);
        rain.update();
    atualizarVentoNatureza(ocean.time);
        chapel.illuminate(weather.uniforms.daylight.value);
        if (mapOpen) {
          playerBody.update(dt, {
            mode,
            holdingMap: true,
            mapRect: journal.chartPanel.getBoundingClientRect(),
            player,
            boat,
            gear,
            slot: 0,
            fishing,
            chart: journal.chart,
            oceanTime: ocean.time,
          });
        }
        mirror.update(renderer,camera,now);
        renderer.render(scene,camera);
        finishFrame?.();
      }
      return;
    }
    let photograph=false;
    if (mode === 'play'||mode==='crossing') weather.advance(dt, camera);
    else if (mode === 'tour' || mode === 'flight' || (mode === 'menu' && firstPlay)) weather.advanceSky(dt, mode === 'flight' ? freeFlight.camera : camera, true);
    ocean.advance(dt);
    mixer.update(dt);
    school.update(dt, weather);

    if (mode === 'play') {
      chapel.update(dt,player);
      const rodActive = fishing.session.controlsRod;
      const look = input.look(dt, rodActive);
      if (!rodActive) player.look(look);
      const commands = input.commands();
      if (commands.journal) {
        openModal(() => journal.show(camera));
        return;
      }
      if (commands.backpack) {
        openModal(() => journal.showBackpack(camera));
        return;
      }
      if (commands.map) {
        openModal(() => journal.showChart(camera));
        return;
      }
      if (commands.leaveBoat && boat.leave(player, true)) fishing.session.cancel();
      if (commands.slot && !rodActive) {
        hud.select(commands.slot);
        fishing.select(commands.slot === 1);
        if (commands.slot === 4) {
          openModal(() => clock.open());
          return;
        }
      }
      anchorNoticeFor = Math.max(0, anchorNoticeFor - dt); player.seaLevel = ocean.seaLevel;
      const movement = input.movement();
      const depth = boat.aboard ? 0 : ocean.surface(player.eye.x,player.eye.z)-player.eye.y;
      dive.update(dt,depth,movement,player.pace,commands.lamp);
      if (commands.photo) {
        if (hud.selectedSlot === 3) {
          photograph = true;
          hud.flashCamera();
        } else {
          photoHintUntil = ocean.time + 1.8;
        }
      }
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
        if (fishingLocked) { if (!boat.anchored) boat.snapshotStep();
          player.velocity.set(0, 0, 0);
          player.pace = 0;
          player.sprinting = false;
        } else if (boat.aboard) {
          if (!boat.anchored) boat.pilot(fixedStep, movement, player);
        } else {
          if (!boat.anchored && Math.abs(boat.speed) > .02) {
            boat.pilot(fixedStep, { forward: 0, strafe: 0, brake: true });
          }
          if (!boat.anchored && Math.abs(boat.speed) <= .02) boat.snapshotStep(); player.move(fixedStep, movement, ocean.surface(player.eye.x, player.eye.z));
          boat.keepPlayerOutside(player);
        }
        elapsed -= fixedStep;
      }
      boat.pose(dt, elapsed / fixedStep);
      if (boat.aboard) boat.syncRider(player);
      player.syncCamera(dt);
      camera.updateMatrixWorld();

      let interaction = fishingLocked && !boat.aboard ? null : boat.interaction(player, camera);
      if(!fishingLocked && !boat.aboard)interaction=ilhaVelha.village?.interaction(camera) ?? chapel.interaction(camera) ?? interaction;
      if(interaction?.talk && ocean.time<replyUntil)interaction=null;
      if (commands.interact && interaction && interaction.label === offeredInteraction?.label
          && interaction.door === offeredInteraction.door && interaction.port === offeredInteraction.port) {
        if(interaction.trade){
          offeredInteraction=null;
          openModal(()=>journal.showBackpack(camera,true));
          return;
        }
        if(interaction.talk){
          reply=interaction.talk();
          replyUntil=ocean.time+5;
        }
        else if(interaction.door){
          playerBody.reachDoor(interaction.door.door,interaction.hit);
          interaction.door.open=!interaction.door.open;
        }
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
      if(journal.chart?.target)journal.chart.update();
      const pitch = camera.rotation.x;
      const speaking=ocean.time<replyUntil && !boat.aboard && !fishingLocked;
      const message = (speaking?reply:'') || fishing.feedback(pitch) || (anchorNoticeFor > 0 ? anchorNotice : boat.feedback(pitch))
        || (ocean.time < photoHintUntil ? 'Selecione a câmera [3] para fotografar' : '')
        || (ocean.time < habitatUntil ? habitatNotice : '');
      const pull = fishing.session.state === 'hooked' ? fishing.session.tension : null;
      const visibleInteraction = interaction?.overboard && message ? null : interaction;
      hud.update(fishing.session.controlsRod ? null : visibleInteraction, message, pull,
        fishing.session, {
          speaking,
          dive,
          player,
          boat,
          chart: journal.chart,
          camera,
          albumCount: journal.album.photos.length,
          bagCount: journal.keptCount(),
          hour: weather.hour,
        });
      touchControls.sync({
        mode,
        interaction: visibleInteraction,
        player,
        boat,
        dive,
        fishing,
        slot: hud.selectedSlot,
      });
    } else if (mode === 'flight') {
      const look = input.look(dt, false);
      const commands = input.commands();
      if (commands.slot === 4) {
        openModal(() => clock.open());
        return;
      }
      freeFlight.update(dt, look, input.movement());
      boat.pose(dt);
      touchControls.sync({ mode });
    } else {
      boat.pose(dt);
      touchControls.sync({ mode });
    }

    if(mode==='play')tracks.update(dt,player,ocean);
    playerBody.update(dt, {
      mode,
      player,
      boat,
      gear,
      slot: hud.selectedSlot,
      fishing,
      chart: journal.chart,
      oceanTime: ocean.time,
      takingPhoto: photograph,
    });
    if(mode==='crossing')audio.update(ocean.time,fishing.session,0,0,dive);
    if(mode==='crossing' && trip.frame(now,dt,!destination || (ilhaVelha.ready && ilhaVelha.village))){
      destination=null;
      mode='play';
      elapsed=0;
      hud.playing(true);
      input.setActive(true);
      input.capture();
    }
    if(mode==='play'){
      const region=camera.position.x>635?'Ilha Velha':'Bonfim';
      if(locationName.textContent!==region)locationName.textContent=region;
    }

    const activeCamera = mode === 'tour'
      ? autoTour.frame(now, dt)
      : (mode === 'flight' || (mode === 'menu' && pausedFromFlight))
        ? freeFlight.camera
        : (mode === 'menu' && firstPlay ? showcase.frame(dt) : camera);
    updateCoast(activeCamera.position);
    ocean.trackBoat(boat.model.position, boat.renderYaw, boat.speed, boat.model);
    ocean.trackSchool(school.center);
    if (mode === 'play') ocean.trackSwimmer(player);
    ocean.follow(activeCamera);
    ilhaVelha.update(destination===1?{position:boat.ports[1].landing}:activeCamera,
      ocean.uniforms.immersed.value,ocean.time,ocean.uniforms.daylight.value,weather.hour,destination===1);
    shoreline.update(ocean,activeCamera.position);
    colonies?.selectNear(activeCamera.position,activeCamera);
    selectShoreDetails(activeCamera.position);

    if (mode === 'play' && !boat.aboard) underwater.walker.copy(player.feet);
    else underwater.walker.set(0,1000,0);
    underwater.lamp.value = mode === 'tour'
      ? autoTour.lamp
      : mode === 'menu' && firstPlay && !pausedFromFlight
        ? showcase.lamp
        : mode === 'play' && dive.submerged && dive.lamp ? dive.strength : 0;
    underwater.update(activeCamera);
    const offshore = seabed.update(activeCamera, ocean.uniforms.immersed.value > .34, ocean.time, canvas.height);
    granite.update(activeCamera, ocean.time, false);

    const swimming = mode === 'play' && player.swimming && !boat.aboard;
    if(mode!=='menu')adjustResolution(dt,photograph);
    particles.update(activeCamera, swimming, dive.exhale, canvas.height);
    const visited = habitats.update(activeCamera, ocean.time, ocean.uniforms.rain.value, ocean.uniforms.daylight.value) ?? offshore;
    garden.update(activeCamera, ocean.time, swimming, canvas.height);
    if(!diveReady && !preparingDive && ocean.uniforms.immersed.value>.42 && !photograph){
      // Let parallel shader compilation finish before the first submerged
      // draw. Keep the browser responsive and freeze breath and movement.
      preparingDive=true;
      prepareMode=mode;
      preparation.hidden=false;
      requestAnimationFrame(()=>warmVisible(renderer,scene,activeCamera,true)
        .catch(error=>console.warn('Compilação antecipada indisponível',error))
        .finally(()=>{
          diveReady=true;
          preparingDive=false;
          preparation.hidden=true;
        }));
      return;
    }
    if (mode === 'play' && visited && journal.discover(visited)) {
      habitatNotice = `${visited.name} · Registrado no caderno`;
      habitatUntil = ocean.time + 3;
    }
    rain.update();
    atualizarVentoNatureza(ocean.time);
    const strike=weather.strike;
    if(strike && !strike.heard && weather.stormTime>=strike.at+1.85){
      strike.heard=true;
      if(mode==='play')audio.thunder();
    }
    lens.update(swimming, ocean.uniforms.immersed.value);
    chapel.illuminate(weather.uniforms.daylight.value);
    mirror.update(renderer,activeCamera,now);
    if(ocean.uniforms.immersed.value>.34)preview.queue.length=0;
    else if(mode==='menu' || (dt>0 && dt<=.021))preview.draw(activeCamera);
    if (mode === 'play' && ocean.uniforms.immersed.value < 0.98) {
      const shadowPeriod = renderer.userData.light ? 4 : renderer.userData.limited ? 3 : 2;
      shadowFrame = (shadowFrame + 1) % shadowPeriod;
      if (shadowFrame === 0) {
        const texel = 54 / lighting.sun.shadow.mapSize.width;
        const sx = Math.round(activeCamera.position.x / texel) * texel;
        const sz = Math.round(activeCamera.position.z / texel) * texel;
        const sy = Math.round(Math.max(ocean.seaLevel, activeCamera.position.y - 1.65) / texel) * texel;
        lighting.sun.target.position.set(sx, sy, sz);
        lighting.sun.position.copy(lighting.sun.target.position)
          .addScaledVector(weather.direction, weather.direction.y < -0.09 ? -46 : 46);
        lighting.sun.target.updateMatrixWorld();
        lighting.sun.updateMatrixWorld();
        renderer.shadowMap.needsUpdate = true;
      }
    } else if (lighting.sun.target.position.x !== 3 || lighting.sun.target.position.z !== 0) {
      lighting.sun.target.position.set(3, 0, 0);
      lighting.sun.position.copy(lighting.sun.target.position)
        .addScaledVector(weather.direction, weather.direction.y < -0.09 ? -46 : 46);
      lighting.sun.target.updateMatrixWorld();
      lighting.sun.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }
    if (mode === 'tour') autoTour.beginRender();
    // At offshore banks even a shallow dive is beyond island visibility.
    // Keep the island in shadow refreshes and restore it for other cameras.
    const islandVisible=bonfim.model.visible;
    const eye=activeCamera.position;
    const radius2=eye.x*eye.x+eye.z*eye.z;
    const remoteDive=(eye.y<ocean.seaLevel-7 && radius2>77*77) ||
      (radius2>160*160 && eye.y<ocean.seaLevel-1 && ocean.uniforms.immersed.value>.99);
    if((activeCamera.userData.fauna || remoteDive) && !renderer.shadowMap.needsUpdate)bonfim.model.visible=false;
    if(bonfim.model.visible && !renderer.shadowMap.needsUpdate && ocean.uniforms.immersed.value>.99)
      coastView.cull(activeCamera);
    renderer.render(scene, activeCamera);
    finishFrame?.();
    coastView.restore();
    bonfim.model.visible=islandVisible;
    if(!backgroundWarmup && !diveReady){
      backgroundWarmup=yieldFrame().then(async()=>{
        if(preparingDive||diveReady)return;
        // Prime a single tile, reusing it if the first dive starts at the reef.
        // Once streaming has begun only the normal streaming queue owns tiles.
        const {x,z}=habitats.reference.position;
        const cx=Math.floor(x/chunkSize),cz=Math.floor(z/chunkSize);
        if(!seabed.chunks.size && !seabed.center)seabed.build(cx,cz);
        const tile=seabed.chunks.get(cx+','+cz);
        const roots=[habitats.reference,tile,habitats.model,seabed.group].filter(Boolean);
        await warmDive(renderer,scene,camera,roots,()=>preparingDive||diveReady,underwater.reefMaps,preview.queue);
        if(!preparingDive)diveReady=true;
      })
        .catch(error=>console.warn('Preparação do mergulho em segundo plano',error));
    }
    if (mode === 'tour') autoTour.report(now);
    if(photograph){
      const photoPlace=visited?.name??(player.swimming?'Águas da Bonfim':'Ilha da Bonfim');
      journal.photograph(canvas,Math.max(0,ocean.seaLevel-camera.position.y),photoPlace);
    }
  });
}

start().catch(error => {
  console.error(error);
  // Only blame WebGL when WebGL is actually the problem. Asset/network
  // failures get their own message so players (and bug reports) point
  // at the real cause instead of a working graphics stack.
  const webgl2 = (() => {
    try { return !!document.createElement('canvas').getContext('webgl2'); }
    catch { return false; }
  })();
  const detail = String(error?.message || error || '');
  const assetFailure = /HTTP \d|Failed to fetch|NetworkError|load.*(texture|image|glb)|404/i.test(detail);
  const msg = !webgl2
    ? 'Não foi possível carregar a ilha: este navegador não tem WebGL 2 ativo. Ative a aceleração de hardware ou tente outro navegador.'
    : assetFailure
      ? 'Não foi possível baixar parte dos arquivos da ilha. Verifique sua conexão e recarregue a página; se persistir, tente o Modo leve.'
      : 'Não foi possível carregar a ilha. Recarregue a página; se persistir, tente o Modo leve e envie o erro do console (F12) no relato.';
  window.dispatchEvent(new CustomEvent('afp:error', { detail: msg }));
  hud.error(msg);
});
