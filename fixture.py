"""Generate the test deck locally with python-pptx."""
from pptx import Presentation

deck = Presentation()
deck.slides.add_slide(deck.slide_layouts[0]).shapes.title.text = 'Folio deck test'
deck.slides.add_slide(deck.slide_layouts[0]).shapes.title.text = 'Folio second slide'
deck.save('test.pptx')
