// Import any other script files here, e.g.:
// import * as myModule from "./mymodule.js";

const GLOW_SPRITE_NAMES = ["mavi", "yesil", "beyaz", "sari", "mor"];
const glowCopies = new WeakMap();
const waterSparkles = new WeakMap();
const beadFallStates = new WeakMap();
const beadPreviousX = new WeakMap();
const maniPageStates = new WeakMap();
const closeButtonEffects = new WeakMap();
const maniStarEffects = new WeakMap();
const bittiPageStates = new WeakMap();
const WATER_SPARKLE_COUNT = 10;
const FALL_TRIGGER_X = 960;
const FALL_GRAVITY = 1500;
const MANI_PAGE_DURATION = 0.55;
const BITTI_PAGE_DURATION = 0.75;
let glowTime = 0;

runOnStartup(async runtime =>
{
	// Code to run on the loading screen.
	// Note layouts, objects etc. are not yet available.
	
	runtime.addEventListener("beforeprojectstart", () => OnBeforeProjectStart(runtime));
});

async function OnBeforeProjectStart(runtime)
{
	// Code to run just before 'On start of layout' on
	// the first layout. Loading has finished and initial
	// instances are created and available to use here.
	
	runtime.addEventListener("tick", () => Tick(runtime));
}

function CreateGlowCopy(objectType, source, phase)
{
	const glow = objectType.createInstance(source.layer.name, source.x, source.y);

	glow._isGlowCopy = true;
	glow._glowPhase = phase;
	glow.isCollisionEnabled = false;
	glow.blendMode = "additive";
	glow.moveAdjacentToInstance(source, false);

	if ("animationName" in source && "setAnimation" in glow)
	{
		glow.setAnimation(source.animationName, "current-frame");
		glow.stopAnimation();
	}

	source.addEventListener("destroy", event =>
	{
		if (!event.isEndingLayout)
			glow.destroy();
	});

	glowCopies.set(source, glow);
	return glow;
}

function UpdateGlow(source, glow)
{
	const wave = (Math.sin(glowTime * 3.2 + glow._glowPhase) + 1) / 2;
	const scale = 1.10 + wave * 0.08;

	glow.x = source.x;
	glow.y = source.y;
	glow.angle = source.angle;
	glow.width = source.width * scale;
	glow.height = source.height * scale;
	glow.opacity = source.opacity * (0.14 + wave * 0.18);
	glow.isVisible = source.isVisible;

	if ("animationFrame" in source && "animationFrame" in glow)
		glow.animationFrame = source.animationFrame;
}

function PseudoRandom01(seed)
{
	const value = Math.sin(seed * 12.9898) * 43758.5453;
	return value - Math.floor(value);
}

function CreateWaterSparkles(runtime, bowl)
{
	const sparkleType = runtime.objects.beyaz;

	if (!sparkleType)
		return [];

	const sparkles = [];

	for (let i = 0; i < WATER_SPARKLE_COUNT; i++)
	{
		const x = PseudoRandom01(i + 1) * 2 - 1;
		const maxY = Math.sqrt(Math.max(0, 1 - x * x));
		const y = (PseudoRandom01(i + 21) * 2 - 1) * maxY;
		const phase = PseudoRandom01(i + 41) * Math.PI * 2;
		const speed = 1.5 + PseudoRandom01(i + 61) * 2;
		const size = 12 + PseudoRandom01(i + 81) * 15;
		const drift = 0.015 + PseudoRandom01(i + 101) * 0.025;
		const armAngle = PseudoRandom01(i + 121) * Math.PI;

		const horizontal = sparkleType.createInstance(bowl.layer.name, bowl.x, bowl.y);
		const vertical = sparkleType.createInstance(bowl.layer.name, bowl.x, bowl.y);

		for (const arm of [horizontal, vertical])
		{
			arm._isWaterSparkle = true;
			arm.isCollisionEnabled = false;
			arm.blendMode = "additive";
			arm.stopAnimation();
			arm.moveAdjacentToInstance(bowl, true);
		}

		sparkles.push({
			horizontal,
			vertical,
			x,
			y,
			phase,
			speed,
			size,
			drift,
			armAngle
		});
	}

	bowl.addEventListener("destroy", event =>
	{
		if (event.isEndingLayout)
			return;

		for (const sparkle of sparkles)
		{
			sparkle.horizontal.destroy();
			sparkle.vertical.destroy();
		}
	});

	waterSparkles.set(bowl, sparkles);
	return sparkles;
}

function UpdateWaterSparkles(bowl, sparkles)
{
	const waterCenterY = bowl.y - bowl.height * 0.07;
	const radiusX = bowl.width * 0.36;
	const radiusY = bowl.height * 0.135;

	for (const sparkle of sparkles)
	{
		const pulse = Math.max(0, Math.sin(glowTime * sparkle.speed + sparkle.phase));
		const shimmer = pulse * pulse;
		const driftX = Math.sin(glowTime * 0.55 + sparkle.phase) * sparkle.drift;
		const driftY = Math.cos(glowTime * 0.4 + sparkle.phase) * sparkle.drift;
		const x = bowl.x + (sparkle.x + driftX) * radiusX;
		const y = waterCenterY + (sparkle.y + driftY) * radiusY;
		const longArm = sparkle.size * (0.75 + shimmer * 0.65);
		const thinArm = Math.max(2, sparkle.size * 0.12);
		const opacity = bowl.opacity * shimmer * 0.72;

		for (const arm of [sparkle.horizontal, sparkle.vertical])
		{
			arm.x = x;
			arm.y = y;
			arm.opacity = opacity;
			arm.isVisible = bowl.isVisible;
		}

		sparkle.horizontal.width = longArm;
		sparkle.horizontal.height = thinArm;
		sparkle.horizontal.angle = bowl.angle + sparkle.armAngle;

		sparkle.vertical.width = thinArm;
		sparkle.vertical.height = longArm;
		sparkle.vertical.angle = bowl.angle + sparkle.armAngle;
	}
}

function GetBowlImagePoint(bowl)
{
	const imagePointIndex = bowl.getImagePointCount() > 1 ? 1 : 0;

	return {
		x: bowl.getImagePointX(imagePointIndex),
		y: bowl.getImagePointY(imagePointIndex)
	};
}

function ShouldStartFalling(bead)
{
	const previousX = beadPreviousX.get(bead);
	const isAtTrigger = Math.abs(bead.x - FALL_TRIGGER_X) <= 2;
	const crossedTrigger = previousX !== undefined &&
		(previousX - FALL_TRIGGER_X) * (bead.x - FALL_TRIGGER_X) <= 0 &&
		previousX !== bead.x;

	beadPreviousX.set(bead, bead.x);
	return isAtTrigger || crossedTrigger;
}

function UpdateFallingBead(bead, bowl, dt)
{
	let state = beadFallStates.get(bead);

	if (!state)
	{
		if (!ShouldStartFalling(bead))
			return;

		state = {
			velocityY: 0,
			spinSpeed: (bead.uid % 2 === 0 ? 1 : -1) * (2.2 + (bead.uid % 4) * 0.35),
			landed: false
		};

		beadFallStates.set(bead, state);
		bead.isCollisionEnabled = false;
	}

	if (state.landed)
		return;

	const target = GetBowlImagePoint(bowl);
	const horizontalFollow = Math.min(1, dt * 4.5);

	state.velocityY += FALL_GRAVITY * dt;
	bead.x += (target.x - bead.x) * horizontalFollow;
	bead.y += state.velocityY * dt;
	bead.angle += state.spinSpeed * dt;

	if (bead.y >= target.y)
	{
		bead.x = target.x;
		bead.y = target.y;
		state.velocityY = 0;
		state.landed = true;
	}
}

function UpdateBeadFalls(runtime)
{
	const bowlType = runtime.objects.kase;
	const bowl = bowlType?.getFirstInstance();

	if (!bowl)
		return;

	for (const spriteName of GLOW_SPRITE_NAMES)
	{
		const objectType = runtime.objects[spriteName];

		if (!objectType)
			continue;

		for (const bead of objectType.getAllInstances())
		{
			if (bead._isGlowCopy || bead._isWaterSparkle || bead._isManiStar)
				continue;

			UpdateFallingBead(bead, bowl, runtime.dt);
		}
	}
}

function EaseOutBack(value)
{
	const c1 = 1.70158;
	const c3 = c1 + 1;
	const x = value - 1;

	return 1 + c3 * x * x * x + c1 * x * x;
}

function StartManiOpening(mani, state)
{
	state.mode = "opening";
	state.time = 0;
	state.openingToken = (state.openingToken ?? 0) + 1;
	mani.isVisible = true;
	mani.layer.isVisible = true;
}

function StartManiClosing(mani, state)
{
	state.mode = "closing";
	state.time = 0;

	// Olay sayfası görünürlüğü hemen kapatsa bile kapanış animasyonu
	// bitene kadar sayfayı ve katmanı ekranda tut.
	mani.isVisible = true;
	mani.layer.isVisible = true;
}

function GetCloseButton(runtime)
{
	const closeType = runtime.objects.kapat ?? runtime.objects.Sprite3;

	if (!closeType)
		return null;

	return closeType.getAllInstances().find(instance => !instance._isCloseGlow) ?? null;
}

function ApplyManiPageFrame(mani, closeButton, state, progress)
{
	const safeProgress = Math.max(0, Math.min(1.08, progress));
	const widthScale = 0.04 + safeProgress * 0.96;
	const heightScale = 0.88 + Math.min(1, safeProgress) * 0.12;

	mani.width = state.baseWidth * widthScale;
	mani.height = state.baseHeight * heightScale;
	mani.angle = state.baseAngle - (1 - Math.min(1, safeProgress)) * 0.075;
	mani.opacity = state.baseOpacity * Math.min(1, safeProgress * 1.35);

	if (closeButton)
	{
		closeButton.isVisible = true;
		closeButton.opacity = state.closeBaseOpacity * Math.min(1, safeProgress);
	}
}

function UpdateManiPageAnimation(runtime)
{
	const mani = runtime.objects.Sprite?.getFirstInstance();

	if (!mani)
		return;

	const closeButton = GetCloseButton(runtime);
	let state = maniPageStates.get(mani);
	const externallyVisible = mani.isVisible && mani.layer.isVisible;

	if (!state)
	{
		state = {
			mode: externallyVisible ? "opening" : "hidden",
			time: 0,
			baseWidth: mani.width,
			baseHeight: mani.height,
			baseAngle: mani.angle,
			baseOpacity: mani.opacity,
			closeBaseOpacity: closeButton?.opacity ?? 1,
			openingToken: 0
		};

		maniPageStates.set(mani, state);

		if (state.mode === "opening")
			StartManiOpening(mani, state);
	}
	else if (state.mode === "hidden" && externallyVisible)
	{
		StartManiOpening(mani, state);
	}
	else if ((state.mode === "open" || state.mode === "opening") && !externallyVisible)
	{
		StartManiClosing(mani, state);
	}

	if (state.mode === "hidden")
		return;

	mani.isVisible = true;
	mani.layer.isVisible = true;
	state.time += runtime.dt;

	const normalizedTime = Math.min(1, state.time / MANI_PAGE_DURATION);

	if (state.mode === "opening")
	{
		ApplyManiPageFrame(mani, closeButton, state, EaseOutBack(normalizedTime));

		if (normalizedTime >= 1)
		{
			state.mode = "open";
			ApplyManiPageFrame(mani, closeButton, state, 1);
		}
	}
	else if (state.mode === "closing")
	{
		const closeProgress = 1 - normalizedTime * normalizedTime * normalizedTime;
		ApplyManiPageFrame(mani, closeButton, state, closeProgress);

		if (normalizedTime >= 1)
		{
			state.mode = "hidden";
			mani.width = state.baseWidth;
			mani.height = state.baseHeight;
			mani.angle = state.baseAngle;
			mani.opacity = state.baseOpacity;
			mani.isVisible = false;
			mani.layer.isVisible = false;

			if (closeButton)
			{
				closeButton.opacity = state.closeBaseOpacity;
				closeButton.isVisible = false;
			}
		}
	}
}

function CreateManiStars(runtime, mani)
{
	const starType = runtime.objects.beyaz;

	if (!starType)
		return null;

	const stars = [];

	for (let i = 0; i < 14; i++)
	{
		const side = i % 4;
		const edgePosition = PseudoRandom01(i + 201) * 1.7 - 0.85;
		let normalX = 0;
		let normalY = 0;
		let edgeX = 0;
		let edgeY = 0;

		if (side === 0)
		{
			edgeX = edgePosition;
			edgeY = -1;
			normalY = -1;
		}
		else if (side === 1)
		{
			edgeX = 1;
			edgeY = edgePosition;
			normalX = 1;
		}
		else if (side === 2)
		{
			edgeX = edgePosition;
			edgeY = 1;
			normalY = 1;
		}
		else
		{
			edgeX = -1;
			edgeY = edgePosition;
			normalX = -1;
		}

		const horizontal = starType.createInstance(mani.layer.name, mani.x, mani.y);
		const vertical = starType.createInstance(mani.layer.name, mani.x, mani.y);

		for (const arm of [horizontal, vertical])
		{
			arm._isManiStar = true;
			arm.isCollisionEnabled = false;
			arm.blendMode = "additive";
			arm.opacity = 0;
			arm.stopAnimation();
			arm.moveAdjacentToInstance(mani, true);
		}

		stars.push({
			horizontal,
			vertical,
			edgeX,
			edgeY,
			normalX,
			normalY,
			delay: PseudoRandom01(i + 221) * 0.5,
			duration: 0.65 + PseudoRandom01(i + 241) * 0.45,
			travel: 28 + PseudoRandom01(i + 261) * 55,
			size: 10 + PseudoRandom01(i + 281) * 13,
			spin: (PseudoRandom01(i + 301) * 2 - 1) * 2.5
		});
	}

	mani.addEventListener("destroy", event =>
	{
		if (event.isEndingLayout)
			return;

		for (const star of stars)
		{
			star.horizontal.destroy();
			star.vertical.destroy();
		}
	});

	const effect = {
		stars,
		openingToken: -1,
		startTime: 0
	};

	maniStarEffects.set(mani, effect);
	return effect;
}

function UpdateManiStars(runtime)
{
	const mani = runtime.objects.Sprite?.getFirstInstance();

	if (!mani)
		return;

	const pageState = maniPageStates.get(mani);

	if (!pageState)
		return;

	let effect = maniStarEffects.get(mani);

	if (!effect)
		effect = CreateManiStars(runtime, mani);

	if (!effect)
		return;

	if (effect.openingToken !== pageState.openingToken)
	{
		effect.openingToken = pageState.openingToken;
		effect.startTime = glowTime;
	}

	const elapsed = glowTime - effect.startTime;
	const isPageShown = pageState.mode !== "hidden" && mani.isVisible && mani.layer.isVisible;
	const cosine = Math.cos(mani.angle);
	const sine = Math.sin(mani.angle);

	for (const star of effect.stars)
	{
		const progress = (elapsed - star.delay) / star.duration;
		const isActive = isPageShown && progress >= 0 && progress <= 1;

		if (!isActive)
		{
			star.horizontal.isVisible = false;
			star.vertical.isVisible = false;
			continue;
		}

		const sparkle = Math.sin(progress * Math.PI);
		const distance = star.travel * progress;
		const localX = star.edgeX * mani.width * 0.52 + star.normalX * distance;
		const localY = star.edgeY * mani.height * 0.52 + star.normalY * distance;
		const x = mani.x + localX * cosine - localY * sine;
		const y = mani.y + localX * sine + localY * cosine;
		const longArm = star.size * (0.55 + sparkle * 0.8);
		const thinArm = Math.max(2, star.size * 0.13);
		const angle = mani.angle + progress * star.spin;

		for (const arm of [star.horizontal, star.vertical])
		{
			arm.x = x;
			arm.y = y;
			arm.opacity = sparkle * 0.82;
			arm.isVisible = true;
		}

		star.horizontal.width = longArm;
		star.horizontal.height = thinArm;
		star.horizontal.angle = angle;

		star.vertical.width = thinArm;
		star.vertical.height = longArm;
		star.vertical.angle = angle;
	}
}

function CreateCloseButtonGlow(runtime, closeButton)
{
	const closeType = runtime.objects.kapat ?? runtime.objects.Sprite3;
	const glow = closeType.createInstance(
		closeButton.layer.name,
		closeButton.x,
		closeButton.y
	);

	glow._isCloseGlow = true;
	glow.isCollisionEnabled = false;
	glow.blendMode = "additive";
	glow.moveAdjacentToInstance(closeButton, false);

	if ("animationName" in closeButton && "setAnimation" in glow)
	{
		glow.setAnimation(closeButton.animationName, "current-frame");
		glow.stopAnimation();
	}

	closeButton.addEventListener("destroy", event =>
	{
		if (!event.isEndingLayout)
			glow.destroy();
	});

	const state = {
		glow,
		baseWidth: closeButton.width,
		baseHeight: closeButton.height,
		baseAngle: closeButton.angle
	};

	closeButtonEffects.set(closeButton, state);
	return state;
}

function UpdateCloseButtonHighlight(runtime)
{
	const closeButton = GetCloseButton(runtime);

	if (!closeButton)
		return;

	let state = closeButtonEffects.get(closeButton);

	if (!state)
		state = CreateCloseButtonGlow(runtime, closeButton);

	const { glow } = state;
	const isShown = closeButton.isVisible && closeButton.layer.isVisible;

	if (!isShown)
	{
		closeButton.width = state.baseWidth;
		closeButton.height = state.baseHeight;
		closeButton.angle = state.baseAngle;
		glow.isVisible = false;
		return;
	}

	const pulse = (Math.sin(glowTime * 4.2) + 1) / 2;
	const buttonScale = 1 + pulse * 0.055;
	const glowScale = 1.18 + pulse * 0.16;

	closeButton.width = state.baseWidth * buttonScale;
	closeButton.height = state.baseHeight * buttonScale;
	closeButton.angle = state.baseAngle + Math.sin(glowTime * 3.1) * 0.025;

	glow.x = closeButton.x;
	glow.y = closeButton.y;
	glow.angle = closeButton.angle;
	glow.width = state.baseWidth * glowScale;
	glow.height = state.baseHeight * glowScale;
	glow.opacity = closeButton.opacity * (0.12 + pulse * 0.20);
	glow.isVisible = true;

	if ("animationFrame" in closeButton && "animationFrame" in glow)
		glow.animationFrame = closeButton.animationFrame;
}

function StartBittiOpening(bitti, state)
{
	state.mode = "opening";
	state.time = 0;
	bitti.isVisible = true;
	bitti.layer.isVisible = true;
}

function ApplyBittiPageFrame(bitti, state, progress)
{
	const safeProgress = Math.max(0, Math.min(1.08, progress));
	const visibleProgress = Math.min(1, safeProgress);
	const unfold = 0.055 + safeProgress * 0.945;
	const widthScale = 0.88 + visibleProgress * 0.12;

	bitti.width = state.baseWidth * widthScale;
	bitti.height = state.baseHeight * unfold;
	bitti.angle = state.baseAngle + (1 - visibleProgress) * 0.055;
	bitti.opacity = state.baseOpacity * Math.min(1, visibleProgress * 1.45);
}

function UpdateBittiPageAnimation(runtime)
{
	const bitti = runtime.objects.bitti?.getFirstInstance();

	if (!bitti)
		return;

	let state = bittiPageStates.get(bitti);
	const externallyVisible = bitti.layer.isVisible;

	if (!state)
	{
		state = {
			mode: externallyVisible ? "opening" : "hidden",
			time: 0,
			baseWidth: bitti.width,
			baseHeight: bitti.height,
			baseAngle: bitti.angle,
			baseOpacity: bitti.opacity
		};

		bittiPageStates.set(bitti, state);

		if (state.mode === "opening")
			StartBittiOpening(bitti, state);
	}
	else if (state.mode === "hidden" && externallyVisible)
	{
		StartBittiOpening(bitti, state);
	}
	else if (state.mode === "open" && !externallyVisible)
	{
		state.mode = "hidden";
		bitti.width = state.baseWidth;
		bitti.height = state.baseHeight;
		bitti.angle = state.baseAngle;
		bitti.opacity = state.baseOpacity;
	}

	if (state.mode !== "opening")
		return;

	bitti.isVisible = true;
	bitti.layer.isVisible = true;
	state.time += runtime.dt;

	const normalizedTime = Math.min(1, state.time / BITTI_PAGE_DURATION);
	const paperProgress = EaseOutBack(normalizedTime);
	ApplyBittiPageFrame(bitti, state, paperProgress);

	if (normalizedTime >= 1)
	{
		state.mode = "open";
		ApplyBittiPageFrame(bitti, state, 1);
	}
}

function Tick(runtime)
{
	glowTime += runtime.dt;
	UpdateBittiPageAnimation(runtime);
	UpdateManiPageAnimation(runtime);
	UpdateManiStars(runtime);
	UpdateCloseButtonHighlight(runtime);
	UpdateBeadFalls(runtime);

	for (let colorIndex = 0; colorIndex < GLOW_SPRITE_NAMES.length; colorIndex++)
	{
		const objectType = runtime.objects[GLOW_SPRITE_NAMES[colorIndex]];

		if (!objectType)
			continue;

		const instances = objectType.getAllInstances();

		for (const source of instances)
		{
			if (source._isGlowCopy || source._isWaterSparkle || source._isManiStar)
				continue;

			let glow = glowCopies.get(source);

			if (!glow)
				glow = CreateGlowCopy(objectType, source, colorIndex * 0.7);

			UpdateGlow(source, glow);
		}
	}

	const bowlType = runtime.objects.kase;

	if (!bowlType)
		return;

	for (const bowl of bowlType.getAllInstances())
	{
		let sparkles = waterSparkles.get(bowl);

		if (!sparkles)
			sparkles = CreateWaterSparkles(runtime, bowl);

		UpdateWaterSparkles(bowl, sparkles);
	}
}
