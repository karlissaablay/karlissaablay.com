$(document).ready(function(){

	// -------------------
	// NAVIGATION SCROLL
	// -------------------
	var $lastScroll = 0;

	$(window).scroll(function(e){
		var $currScroll = $(this).scrollTop();

		// SCROLL DOWN
		if( $currScroll > $lastScroll){
			// console.log("scrolled down");
			$('nav').removeClass("active");
		} else {
		// SCROLL UP
			// console.log("scrolled up");
			$('nav').addClass("active");

			if( $(this).scrollTop() < 50 ){
				$('nav').removeClass("active--bg");
			} else{
				$('nav').addClass("active--bg");
			}
		}
		$lastScroll = $currScroll;
	});

	// -------------------
	// LINK SMOOTH SCROLL
	// -------------------
	var target;
	var navHeight;

	setTimeout (function () {
		$("a.scroll").click(function(event) {
			// console.log("Scroll animation called.");

			target = $(this).attr("href");

			event.preventDefault();

		    $("html, body").animate({
		        scrollTop: $(target).offset().top
		    }, "slow");
		});
	}, 1000);

	// -------------------
	// HIGHLIGHT
	// -------------------
	$('h2.highlight').each(function(){
		if($(this).visible(true) && !$(this).hasClass('highlight--active')){
			// console.log('visible');
			$(this).addClass('highlight--active');
		}
	});

	// WHEN ANIMATION ENDS
	$(".highlight").bind("webkitAnimationEnd mozAnimationEnd oAnimationEnd oanimationend animationend", function(){
		// console.log('done');
		$(this).css("color", "rgba(51,51,51,1)");
	});

	$(window).scroll(function(){
		$('h2.highlight').each(function(){
			if($(this).visible(true)){
				if(!$(this).hasClass('highlight--active')){
					console.log('visible');
					$(this).addClass('highlight--active');
				}
			} else if(!$(this).visible() && $(this).hasClass('highlight--active')){
				// console.log('not visible');
				$(this).removeClass('highlight--active');
				$(this).css("color", "rgba(51,51,51,0)");
			}
		});
	});

	// -------------------
	// FADE IN W/ SLIDE
	// -------------------
	$('.animated.fadeInUpShort').each(function(){
		if($(this).visible(true) && !$(this).hasClass('fadeInUpShort--active')){
			console.log('visible');
			$(this).addClass('fadeInUpShort--active');
		}
	});

	$(window).scroll(function(){
		$('.animated.fadeInUpShort').each(function(){
			if($(this).visible(true)){
				if(!$(this).hasClass('fadeInUpShort--active')){
					console.log('visible');
					$(this).addClass('fadeInUpShort--active');
				}
			} else if(!$(this).visible(true) && $(this).hasClass('fadeInUpShort--active')){
				console.log('not visible');
				$(this).removeClass('fadeInUpShort--active');
			}
		});
	});

	// -------------------
	// LAZY LOAD IMAGES
	// -------------------
	$(function() {
		$("img").lazy({
			effect : "fadeIn",
			effectspeed: 900 ,
			threshold: 100
		});
	});

	// -------------------
	// FANCYBOX
	// -------------------
	$("a.work-images__image").fancybox();
	$(".game__play").fancybox();

	$("a.work-images__image.work-images__image--1440").fancybox({
		iframe : {
			css : {
				"max-width" : '1440px'
			}
		}
	});

	$("a.work-images__image.work-images__image--750").fancybox({
		iframe : {
			css : {
				"max-width" : '750px'
			}
		}
	});

});
